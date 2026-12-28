// server.js - Frontend estático + API en un solo servicio (Render)
require('dotenv').config();

const path = require('path');
const crypto = require('crypto');
const express = require('express');
const { createClient } = require('@supabase/supabase-js');
const nodemailer = require('nodemailer');
const { MercadoPagoConfig, Preference, Payment } = require('mercadopago');

const app = express();
app.use(express.json());

app.set('trust proxy', 1);
app.get('/api/health', (req, res) => res.json({ ok: true, commit: process.env.RENDER_GIT_COMMIT || null }));
app.use(express.static(path.join(__dirname, 'client', 'dist'), {
  setHeaders(res, file) {
    const hashed = file.includes(`${path.sep}assets${path.sep}`);
    res.setHeader('Cache-Control', hashed ? 'public, max-age=31536000, immutable' : 'no-cache');
  },
}));

const supabaseAdmin = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

function getMpClient() {
  if (!process.env.MP_ACCESS_TOKEN) return null;
  return new MercadoPagoConfig({ accessToken: process.env.MP_ACCESS_TOKEN });
}

function baseUrl(req) {
  return process.env.APP_BASE_URL || `${req.protocol}://${req.get('host')}`;
}

function getMailTransport() {
  if (!process.env.SMTP_HOST || !process.env.SMTP_USER || !process.env.SMTP_PASS) return null;
  return nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    secure: process.env.SMTP_SECURE === 'true',
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
  });
}

function receiptHtml(sale) {
  const receiptNo = 'REC-' + String(sale.id).slice(0, 8).toUpperCase();
  return `
    <div style="font-family: Georgia, serif; max-width: 480px; margin: 0 auto; border: 1px solid #ddd; padding: 24px;">
      <h2 style="margin: 0 0 4px">Queen Elizabeth Academy</h2>
      <p style="color:#666; margin-top:0">Recibo de pago — ${receiptNo}</p>
      <hr />
      <p><strong>Alumno:</strong> ${sale.student_name || '—'}</p>
      <p><strong>Plan:</strong> ${sale.plan_name || '—'}</p>
      <p><strong>Fecha:</strong> ${new Date(sale.created_at).toLocaleDateString('es-AR')}</p>
      <p><strong>Estado:</strong> ${sale.status}</p>
      <p style="font-size: 1.2em"><strong>Monto:</strong> $${Number(sale.amount || 0).toLocaleString('es-AR')}</p>
      <p style="color:#999; font-size: 0.8em; margin-top: 24px">Comprobante generado digitalmente.</p>
    </div>`;
}

async function requireAuth(req, res, next) {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.replace('Bearer ', '');
  if (!token) return res.status(401).json({ error: 'Falta token de autenticación' });

  const { data, error } = await supabaseAdmin.auth.getUser(token);
  if (error || !data.user) {
    return res.status(401).json({ error: 'Token inválido o expirado' });
  }

  const { data: profile, error: profileError } = await supabaseAdmin
    .from('profiles')
    .select('role, payment_status')
    .eq('id', data.user.id)
    .single();
  if (profileError || !profile) {
    return res.status(401).json({ error: 'Perfil no encontrado' });
  }

  if (profile.role === 'student' && profile.payment_status === 'cancelado') {
    return res.status(403).json({ error: 'Cuenta suspendida', code: 'ACCOUNT_SUSPENDED' });
  }

  req.user = { id: data.user.id, role: profile.role, paymentStatus: profile.payment_status };
  next();
}

const authorize = (role) => (req, res, next) => {
  if (req.user.role !== role) return res.status(403).json({ error: 'Acceso denegado' });
  next();
};

async function requirePaidPlan(req, res, next) {
  if (req.user.paymentStatus === 'pagado') return next();

  const { data: sale, error } = await supabaseAdmin
    .from('sales')
    .select('id, status')
    .eq('student_user_id', req.user.id)
    .eq('status', 'pagado')
    .limit(1)
    .maybeSingle();
  if (error) return res.status(500).json({ error: error.message });
  if (!sale) {
    return res.status(403).json({
      error: 'Necesitás tener un plan pagado y confirmado para rendir el Test de Nivel.',
      code: 'PLAN_NOT_PAID',
    });
  }
  next();
}

app.get('/api/level-test/questions', requireAuth, requirePaidPlan, async (req, res) => {
  const { data, error } = await supabaseAdmin
    .from('level_test_questions')
    .select('id, level, skill, question, options, audio_url')
    .eq('is_active', true);
  if (error) return res.status(500).json({ error: error.message });
  res.json({ questions: data });
});

const CEFR_ORDER = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];

function assignLevel(levelScores) {
  let assigned = 'A1';
  for (const level of CEFR_ORDER) {
    const s = levelScores[level];
    if (!s || s.total === 0) continue;
    const ratio = s.correct / s.total;
    if (ratio >= 0.6) {
      assigned = level;
    } else {
      break;
    }
  }
  return assigned;
}

app.post('/api/level-test/submit', requireAuth, requirePaidPlan, async (req, res) => {
  const { answers, cheatEvents, startedAt } = req.body || {};
  if (!Array.isArray(answers) || answers.length === 0) {
    return res.status(400).json({ error: 'Faltan respuestas.' });
  }

  const { data: existing, error: existingError } = await supabaseAdmin
    .from('level_test_results')
    .select('id')
    .eq('student_id', req.user.id)
    .limit(1)
    .maybeSingle();
  if (existingError) return res.status(500).json({ error: existingError.message });
  if (existing) return res.status(409).json({ error: 'Ya rendiste el Test de Nivel. No se puede repetir.' });

  const { data: questions, error: qError } = await supabaseAdmin
    .from('level_test_questions')
    .select('id, level, correct_index')
    .eq('is_active', true);
  if (qError) return res.status(500).json({ error: qError.message });

  const qMap = Object.fromEntries(questions.map((q) => [q.id, q]));
  const levelScores = {};
  let score = 0;
  questions.forEach((q) => {
    levelScores[q.level] = levelScores[q.level] || { correct: 0, total: 0 };
    levelScores[q.level].total += 1;
  });
  const seen = new Set();

  const gradedAnswers = answers.map((a) => {
    const q = qMap[a.question_id];
    if (!q || seen.has(a.question_id)) return { question_id: a.question_id, selected_index: a.selected_index, correct: false };
    const correct = q.correct_index === a.selected_index;
    seen.add(a.question_id);
    if (correct) {
      levelScores[q.level].correct += 1;
      score += 1;
    }
    return { question_id: a.question_id, selected_index: a.selected_index, correct };
  });

  const levelAssigned = assignLevel(levelScores);
  const flaggedCheat = Array.isArray(cheatEvents) && cheatEvents.length > 0;

  const { data: inserted, error: insertError } = await supabaseAdmin
    .from('level_test_results')
    .insert([
      {
        student_id: req.user.id,
        level_assigned: levelAssigned,
        score,
        total_questions: questions.length,
        answers: gradedAnswers,
        flagged_cheat: flaggedCheat,
        cheat_events: cheatEvents || [],
        started_at: startedAt || new Date().toISOString(),
        completed_at: new Date().toISOString(),
      },
    ])
    .select()
    .single();
  if (insertError?.code === '23505') return res.status(409).json({ error: 'Ya rendiste el Test de Nivel.' });
  if (insertError) return res.status(500).json({ error: insertError.message });

  const { error: levelError } = await supabaseAdmin.from('profiles').update({ level: levelAssigned }).eq('id', req.user.id);
  if (levelError) console.error('No se pudo guardar el nivel:', levelError.message);

  res.json({ result: inserted });
});

app.post('/api/receipts/send', requireAuth, async (req, res) => {
  if (!['admin', 'teacher'].includes(req.user.role)) {
    return res.status(403).json({ error: 'Acceso denegado' });
  }
  const { saleId } = req.body || {};
  if (!saleId) return res.status(400).json({ error: 'Falta saleId' });

  const { data: sale, error: saleError } = await supabaseAdmin
    .from('sales')
    .select('*')
    .eq('id', saleId)
    .single();
  if (saleError || !sale) return res.status(404).json({ error: 'Venta no encontrada' });
  if (!sale.student_email) return res.status(400).json({ error: 'Esta venta no tiene email de alumno cargado' });

  const transport = getMailTransport();
  if (!transport) {
    return res.status(503).json({
      error:
        'El envío de mail no está configurado todavía. Faltan las variables SMTP_HOST, SMTP_USER y SMTP_PASS en el servidor.',
    });
  }

  try {
    await transport.sendMail({
      from: process.env.SMTP_FROM || process.env.SMTP_USER,
      to: sale.student_email,
      subject: `Tu recibo — Queen Elizabeth Academy (${sale.plan_name || 'Plan'})`,
      html: receiptHtml(sale),
    });
    res.json({ ok: true });
  } catch (err) {
    console.error('Error enviando recibo:', err.message);
    res.status(500).json({ error: 'No se pudo enviar el mail. Revisá las credenciales SMTP.' });
  }
});

async function verifyToken(req, res, next) {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.replace('Bearer ', '');
  if (!token) return res.status(401).json({ error: 'Falta token de autenticación' });
  const { data, error } = await supabaseAdmin.auth.getUser(token);
  if (error || !data.user) return res.status(401).json({ error: 'Token inválido o expirado' });
  req.authUser = data.user;
  next();
}

app.post('/api/auth/ensure-profile', verifyToken, async (req, res) => {
  const { displayName } = req.body || {};
  const user = req.authUser;

  const { data: existing } = await supabaseAdmin
    .from('profiles')
    .select('id')
    .eq('id', user.id)
    .maybeSingle();
  if (existing) return res.json({ ok: true, alreadyExisted: true });

  const { error } = await supabaseAdmin.from('profiles').insert([
    {
      id: user.id,
      email: user.email,
      display_name: displayName || user.email?.split('@')[0] || 'Usuario',
      role: 'student',
      payment_status: 'pendiente',
    },
  ]);
  if (error) return res.status(500).json({ error: error.message });
  res.json({ ok: true, alreadyExisted: false });
});

app.delete('/api/admin/users/:id', requireAuth, async (req, res) => {
  if (req.user.role !== 'admin') return res.status(403).json({ error: 'Acceso denegado' });
  const { id } = req.params;
  if (id === req.user.id) return res.status(400).json({ error: 'No podés borrar tu propia cuenta.' });

  const { error } = await supabaseAdmin.auth.admin.deleteUser(id);
  if (error) return res.status(500).json({ error: error.message });
  res.json({ ok: true });
});

app.post('/api/payments/create-preference', requireAuth, async (req, res) => {
  const mpClient = getMpClient();
  if (!mpClient) return res.status(500).json({ error: 'Mercado Pago no está configurado (falta MP_ACCESS_TOKEN)' });

  const { planSlug, saleId: existingSaleId } = req.body || {};

  let sale;
  let planName;
  let amount;

  if (existingSaleId) {
    const { data: existing, error: existingError } = await supabaseAdmin
      .from('sales')
      .select('*')
      .eq('id', existingSaleId)
      .eq('student_user_id', req.user.id)
      .single();
    if (existingError || !existing) return res.status(404).json({ error: 'Venta no encontrada' });
    if (existing.status !== 'pendiente') {
      return res.status(409).json({ error: 'Esta venta ya no está pendiente de pago.' });
    }
    if (existing.plan_id) {
      const { data: active } = await supabaseAdmin
        .from('plans').select('id').eq('id', existing.plan_id).eq('is_active', true).maybeSingle();
      if (!active) return res.status(409).json({ error: 'Ese plan ya no está disponible.' });
    }
    sale = existing;
    planName = existing.plan_name;
    amount = existing.amount;
  } else {
    if (!planSlug) return res.status(400).json({ error: 'Falta el plan' });
    const { data: plan, error: planError } = await supabaseAdmin
      .from('plans')
      .select('*')
      .eq('slug', planSlug)
      .eq('is_active', true)
      .maybeSingle();
    if (planError || !plan) return res.status(404).json({ error: 'Plan no encontrado' });

    const { data: profile } = await supabaseAdmin
      .from('profiles')
      .select('display_name, email')
      .eq('id', req.user.id)
      .single();

    const { data: open } = await supabaseAdmin
      .from('sales').select('*')
      .eq('student_user_id', req.user.id).eq('plan_id', plan.id).eq('status', 'pendiente')
      .eq('amount', plan.price).limit(1).maybeSingle();

    const { data: newSale, error: saleError } = open ? { data: open } : await supabaseAdmin
      .from('sales')
      .insert([
        {
          plan_id: plan.id,
          plan_name: plan.name,
          amount: plan.price,
          student_name: profile?.display_name || '',
          student_email: profile?.email || '',
          student_user_id: req.user.id,
          status: 'pendiente',
        },
      ])
      .select()
      .single();
    if (saleError) return res.status(500).json({ error: saleError.message });
    sale = newSale;
    planName = plan.name;
    amount = plan.price;
  }

  const origin = baseUrl(req);
  try {
    const preference = new Preference(mpClient);
    const result = await preference.create({
      body: {
        items: [
          {
            title: `Queen Elizabeth Academy — Plan ${planName}`,
            quantity: 1,
            unit_price: Number(amount),
            currency_id: 'ARS',
          },
        ],
        external_reference: sale.id,
        back_urls: {
          success: `${origin}/dashboard?pago=exito`,
          pending: `${origin}/dashboard?pago=pendiente`,
          failure: `${origin}/dashboard?pago=error`,
        },
        auto_return: 'approved',
        notification_url: `${origin}/api/payments/webhook`,
      },
    });
    res.json({ initPoint: result.init_point, saleId: sale.id });
  } catch (err) {
    console.error('Mercado Pago create-preference:', err);
    res.status(500).json({ error: 'No se pudo crear la preferencia de pago' });
  }
});

// Única función que cambia el estado de una venta según Mercado Pago (idempotente).
async function applyPayment(info) {
  const saleId = info.external_reference;
  if (!saleId) return;
  const { data: sale, error } = await supabaseAdmin.from('sales').select('*').eq('id', saleId).maybeSingle();
  if (error) throw error;
  if (!sale) return;

  const reverted = ['refunded', 'charged_back'].includes(info.status);
  let status;
  if (info.status === 'approved') {
    if (info.currency_id !== 'ARS' || Number(info.transaction_amount) < Number(sale.amount)) {
      console.error('MP: monto/moneda no coincide', { saleId, paymentId: info.id });
      return;
    }
    if (sale.status === 'pagado' && sale.mp_payment_id && sale.mp_payment_id !== String(info.id)) {
      console.error('MP: posible DOBLE COBRO, revisar', { saleId, paymentId: info.id });
      return;
    }
    status = 'pagado';
  } else if (reverted && sale.mp_payment_id === String(info.id)) {
    status = 'cancelado';
  } else {
    return; // rechazado/pendiente: la venta sigue pendiente y se puede reintentar
  }

  const upd = await supabaseAdmin.from('sales').update({ status, mp_payment_id: String(info.id) }).eq('id', saleId);
  if (upd.error) throw upd.error;
  if (!sale.student_user_id) return;
  const prof = await supabaseAdmin
    .from('profiles')
    .update({ payment_status: status === 'pagado' ? 'pagado' : 'pendiente' })
    .eq('id', sale.student_user_id)
    .neq('payment_status', 'cancelado'); // una baja no se reactiva sola
  if (prof.error) throw prof.error;
}

function validSignature(req) {
  const secret = process.env.MP_WEBHOOK_SECRET;
  if (!secret) return true; // igual se consulta el pago real a la API de MP
  const parts = Object.fromEntries(
    String(req.get('x-signature') || '').split(',').map((p) => p.trim().split('='))
  );
  const id = String(req.query['data.id'] || '').toLowerCase();
  const requestId = req.get('x-request-id');
  const manifest = (id ? `id:${id};` : '') + (requestId ? `request-id:${requestId};` : '') + `ts:${parts.ts};`;
  const expected = crypto.createHmac('sha256', secret).update(manifest).digest('hex');
  const given = String(parts.v1 || '');
  return given.length === expected.length && crypto.timingSafeEqual(Buffer.from(given), Buffer.from(expected));
}

app.post('/api/payments/webhook', async (req, res) => {
  const mpClient = getMpClient();
  if (!mpClient) return res.sendStatus(503);
  const paymentId = req.query['data.id'] || req.body?.data?.id;
  const topic = req.query.type || req.body?.type;
  if (!paymentId || topic !== 'payment') return res.sendStatus(200);
  if (!validSignature(req)) return res.sendStatus(401);
  try {
    await applyPayment(await new Payment(mpClient).get({ id: paymentId }));
    res.sendStatus(200);
  } catch (err) {
    console.error('Mercado Pago webhook error:', err);
    res.sendStatus(500); // MP reintenta
  }
});

// Respaldo si el webhook se demora o se pierde
app.post('/api/payments/sync', requireAuth, async (req, res) => {
  const mpClient = getMpClient();
  if (!mpClient) return res.sendStatus(503);
  const { data: sale } = await supabaseAdmin
    .from('sales').select('id').eq('id', req.body?.saleId).eq('student_user_id', req.user.id).maybeSingle();
  if (!sale) return res.status(404).json({ error: 'Venta no encontrada' });
  try {
    const found = await new Payment(mpClient).search({ options: { external_reference: sale.id } });
    const approved = (found.results || []).find((p) => p.status === 'approved');
    if (approved) await applyPayment(approved);
    res.json({ paid: !!approved });
  } catch (err) {
    console.error('Mercado Pago sync:', err);
    res.status(502).json({ error: 'No se pudo consultar Mercado Pago' });
  }
});

app.get(/^(?!\/api).*/, (req, res) => {
  res.sendFile(path.join(__dirname, 'client', 'dist', 'index.html'));
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Academy corriendo en puerto ${PORT}`));
