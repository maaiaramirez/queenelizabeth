# Guía de cambios: curso de verano

## 0. Antes de aplicar (bloqueante)
- [ ] Backup de Supabase.
- [ ] Buscar cuentas infiltradas: `select email, role, created_at from profiles where role <> 'student';`
- [ ] Cambiar el código docente dentro de `claim_teacher_role` (el anterior estaba visible en el formulario). Confirmar que la función es `security definer`; si no, el guard nuevo la bloquea.
- [ ] Revisar duplicados (la migración falla si hay): `select student_id, count(*) from level_test_results group by 1 having count(*) > 1;`
- [ ] Revisar otras policies y triggers: `select * from pg_policies where schemaname in ('public','storage');`

## 1. Pagos y DNS
- [ ] SQL Editor: correr `supabase/2026-12_hardening_clases.sql`. Recién después desplegar el código.
- [ ] Render > Environment: `APP_BASE_URL`, `MP_ACCESS_TOKEN`, `MP_WEBHOOK_SECRET`, `VITE_*`.
- [ ] Mercado Pago > Webhooks: evento Pagos, URL `https://TU-DOMINIO/api/payments/webhook`, copiar la clave secreta. Probar un pago real chico: si el webhook devuelve 401, quitar `MP_WEBHOOK_SECRET` (el estado igual se verifica contra la API de MP) y revisar la firma.
- [ ] `plans.price` es lo que se cobra en ARS y ahora también lo que muestra la landing (antes: 29/59/99 fijos). Verificar valores y slugs explorer/scholar/royal.
- [ ] Render: Add Custom Domain (apex y www).
- [ ] Cloudflare: CNAME `@` y `www` a `queen-elizabeth-academy-zkrr.onrender.com`, "DNS only" hasta que Render emita el certificado; después proxy activado y SSL **Full (strict)**.
- [ ] Cache Rules: `/api/*` bypass; `/assets/*` cacheable 1 año; HTML sin "Cache Everything". Sin challenge/Bot Fight sobre el webhook.
- [ ] Supabase Auth: Site URL y Redirect URLs al dominio nuevo.

## Deploy automático
- [ ] Render > Settings: repo correcto, rama `main`, Auto-Deploy "On Commit". `render.yaml` solo rige si el servicio está gestionado como Blueprint.
- [ ] Si sigue sin desplegar: reconectar la app de GitHub de Render, o usar el Deploy Hook desde una Action (URL como secret).
- [ ] Verificar versión en `/api/health` (campo `commit`).
- [ ] Se elimina el workflow de GitHub Pages: publicaba el repo entero. Desactivar Pages en GitHub.
- El plan free se duerme sin tráfico y demora webhooks; para cobrar en serio conviene un plan pago.

## 2. Auth / DB
- Rol: nunca se toma del cliente. 401 = sin token o inválido; 403 = sin permiso, sin plan o suspendido.
- Contacto: cargar `site_settings` (whatsapp en formato internacional, phone, email). Sin dato, el enlace no aparece.

## 3. Clases
Docente: crear curso (admin) y lección, luego "Clases grabadas": enlace, publicar, actividad opcional (admin).
Alumno (`/clases`): requiere plan pagado, nivel del curso <= nivel asignado y las clases anteriores completadas.
Videos en YouTube "no listado" o Vimeo: quien tenga el enlace puede compartirlo.

## Riesgos a vigilar
- `/materiales` no aplica nivel ni pago, y el bucket usa URLs públicas: no subir ahí las grabaciones.
- RLS de `sales`, `courses`, `lessons`, `cancellations` y `enrollments` no está en el repo: auditarla.
- Un docente puede registrar ventas como pagadas (comportamiento actual, decidir si queda).
- Anti-cheat: corre en el navegador y el límite de 20 min no se valida en el servidor.
- Doble cobro: se loguea "DOBLE COBRO"; el reembolso es manual.
- El proxy de Vite no cambia: el front usa `/api` relativo, sin CORS en producción.

## 4. Smoke test antes de abrir
1. Registro normal y con `role: admin` forzado en signUp: ambos quedan `student`.
2. Alumno: `update profiles set role/payment_status` desde consola falla.
3. Pago aprobado: venta `pagado`, banner desaparece. Rechazado: sigue pendiente y reintenta.
4. Reenviar el mismo webhook: sin cambios. Pagar venta ya pagada: 409.
5. Test sin pago: 403. Segundo envío: 409. Responder solo una pregunta por nivel no da C2.
6. Clase 2 bloqueada hasta completar la 1; nivel superior bloqueado.
7. Baja: pantalla suspendida y API 403.
8. Admin: `/admin/usuarios` y `/comercial` se ven bien; docente solo edita sus cursos.

## Pendiente
- Retoques de UI: falta el detalle del audio. La paleta actual es navy/dorado/marfil, no violeta/beige; no se cambió.

---
## Segunda tanda: landing, planes, buscador, logros

### Checklist
- [ ] Landing: `HomeView.vue` (hero, tutores, Holmes Wonder, 2 planes), `TestimonialCarousel.vue`.
- [ ] Assets: copiar `client/src/assets/brand/logoqueen.jpeg`; fotos en `client/src/assets/testimonios/` y su nombre en `src/data/testimonios.js`.
- [ ] Planes: correr `supabase/2026-12_dos_planes.sql` después del SQL de seguridad y justo antes de desplegar. Cancela ventas pendientes con precio viejo.
- [ ] Admin: buscador local en `AdminUsersView.vue` (sin consultas nuevas).
- [ ] Logros: se quitó la racha fija "12 días". Las insignias de la landing quedan como "Próximamente": no hay tablas ni RPC de logros en el repo (solo `lesson_progress`, que agrega este patch).

### Riesgos
- Los links de pago viejos ya generados en Mercado Pago siguen siendo pagables.
- `?plan=royal` queda sin plan; revisar enlaces compartidos.
- Definir si las 2/4 horas son por semana o por mes y aclararlo en la landing.
- Testimonios, cifras (4,200+, 98%, 32 tutores), "Primera semana sin costo", "Garantía de 30 días" y "BBC Partner": publicar solo lo que sea cierto.
- Render/Cloudflare: comprobar `/api/health` y purgar caché si se ve la versión vieja.

### Smoke test
1. Hero nuevo, 2 planes ($80.000 / $90.000), carrusel con flechas y teclado, a 360 px sin scroll lateral.
2. Sin `logoqueen.jpeg` se ve la corona; con el archivo, el logo.
3. `/register?plan=explorer` y `scholar` llegan a Checkout con el monto correcto; `royal` no.
4. Admin: buscar con y sin tildes, cambiar rol con filtro activo. Alumno no entra a `/admin/usuarios`.

---
## Tercera tanda: UI de los perfiles
`assets/theme.css` (tokens), `DashboardLayout.vue` (menú agrupado, drawer, topbar), `SearchToolbar.vue`, `FileDropzone.vue`, `stores/ui.js`.

### Checklist visual
- [ ] 360, 768 y 1280 px: sin scroll lateral de página; en mobile abre y cierra el menú (toque afuera, Esc, al navegar).
- [ ] Alumno no ve Administración ni Docencia; `/admin/usuarios` por URL lo redirige. Suspendido ve solo el bloqueo.
- [ ] Buscadores: limpiar con ✕, el texto se conserva al volver.
- [ ] Subida: formato inválido, más de 50 MB, quitar, reemplazar, error y éxito.
- [ ] Contraste: revisar textos lila en la landing.
- [ ] Teclado: foco visible en menú, buscador y dropzone.
