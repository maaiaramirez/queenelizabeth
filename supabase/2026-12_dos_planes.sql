-- Correr DESPUÉS de 2026-12_hardening_clases.sql
begin;
do $$ begin
  if (select count(*) from plans where slug in ('explorer','scholar')) <> 2 then
    raise exception 'Faltan los planes explorer/scholar';
  end if;
end $$;
update plans set price=80000, name='Plan 2 horas', is_active=true where slug='explorer';
update plans set price=90000, name='Plan 4 horas', is_active=true where slug='scholar';
update plans set is_active=false where slug not in ('explorer','scholar');
-- Ventas pendientes con plan dado de baja o precio viejo
update sales s set status='cancelado' from plans p
  where s.plan_id=p.id and s.status='pendiente' and (not p.is_active or s.amount<>p.price);
commit;
