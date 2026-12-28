begin;
create or replace function public.is_admin() returns boolean language sql stable security definer set search_path=public as
$$ select exists(select 1 from profiles where id=auth.uid() and role='admin') $$;
create or replace function public.is_staff() returns boolean language sql stable security definer set search_path=public as
$$ select exists(select 1 from profiles where id=auth.uid() and role in ('admin','teacher')) $$;

alter table profiles add column if not exists level text;
update profiles p set level=r.level_assigned from level_test_results r where r.student_id=p.id and p.level is null;

-- Anti escalada de privilegios (invoker: current_user es el rol que llama)
create or replace function public.guard_profiles() returns trigger language plpgsql as $$
begin
  if tg_op='INSERT' then
    new.role:='student'; new.payment_status:='pendiente'; new.level:=null;
  elsif current_user in ('anon','authenticated') and not public.is_admin() then
    if new.role is distinct from old.role or new.level is distinct from old.level
       or (new.payment_status is distinct from old.payment_status and new.payment_status<>'cancelado') then
      raise exception 'No autorizado' using errcode='42501';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists guard_profiles on profiles;
create trigger guard_profiles before insert or update on profiles for each row execute function public.guard_profiles();

create or replace function public.guard_sales() returns trigger language plpgsql as $$
begin
  if current_user in ('anon','authenticated') and not public.is_staff() then
    if tg_op='UPDATE' then raise exception 'No autorizado' using errcode='42501'; end if;
    new.status:='pendiente'; new.student_user_id:=auth.uid();
    select price,name into new.amount,new.plan_name from public.plans where id=new.plan_id and is_active;
    if not found then raise exception 'Plan inválido'; end if;
  end if;
  return new;
end $$;
drop trigger if exists guard_sales on sales;
create trigger guard_sales before insert or update on sales for each row execute function public.guard_sales();
alter table sales add column if not exists mp_payment_id text;

-- Test de nivel: intento único y respuestas correctas ocultas
create unique index if not exists level_test_one_attempt on level_test_results(student_id);
do $$ declare r record; begin
  for r in select policyname,tablename from pg_policies where schemaname='public'
    and tablename in ('level_test_questions','level_test_results') loop
    execute format('drop policy %I on public.%I',r.policyname,r.tablename);
  end loop;
end $$;
alter table level_test_questions enable row level security;
alter table level_test_results enable row level security;
create policy q_admin on level_test_questions for all to authenticated using (is_admin()) with check (is_admin());
create policy r_read on level_test_results for select to authenticated using (student_id=auth.uid() or is_staff());

-- Datos institucionales (una sola fuente)
create table if not exists site_settings(key text primary key, value text not null default '');
insert into site_settings(key) values ('whatsapp'),('phone'),('email'),('instagram') on conflict do nothing;
alter table site_settings enable row level security;
drop policy if exists s_read on site_settings; drop policy if exists s_admin on site_settings;
create policy s_read on site_settings for select using (true);
create policy s_admin on site_settings for all to authenticated using (is_admin()) with check (is_admin());

-- Clases grabadas (tipos de FK tomados de las tablas reales)
do $$ declare lt text; begin
  select format_type(atttypid,atttypmod) into lt from pg_attribute where attrelid='public.lessons'::regclass and attname='id';
  execute format('create table if not exists public.lesson_videos(lesson_id %s primary key references public.lessons(id) on delete cascade, video_url text not null check (video_url ~ ''^https://''), description text, is_published boolean not null default false)',lt);
  execute format('create table if not exists public.lesson_progress(student_id uuid references public.profiles(id) on delete cascade, lesson_id %s references public.lessons(id) on delete cascade, completed_at timestamptz not null default now(), primary key(student_id,lesson_id))',lt);
  execute format('alter table public.extra_activities add column if not exists lesson_id %s references public.lessons(id) on delete set null',lt);
end $$;

create or replace function public.can_manage_lesson(p public.lessons.id%type) returns boolean
language sql stable security definer set search_path=public as $$
  select is_admin() or exists(select 1 from lessons l join courses c on c.id=l.course_id
    join profiles me on me.id=auth.uid() and me.role='teacher' where l.id=p and c.teacher_id=me.id) $$;

create or replace function public.can_access_lesson(p public.lessons.id%type) returns boolean
language sql stable security definer set search_path=public as $$
  select can_manage_lesson(p) or exists(
    select 1 from lessons l
    join courses c on c.id=l.course_id
    join lesson_videos v on v.lesson_id=l.id and v.is_published
    join profiles me on me.id=auth.uid() and me.payment_status='pagado'
    where l.id=p
      and coalesce(array_position(array['A1','A2','B1','B2','C1','C2'],c.level::text),1)
        <= coalesce(array_position(array['A1','A2','B1','B2','C1','C2'],me.level),1)
      and not exists(select 1 from lessons a join lesson_videos av on av.lesson_id=a.id and av.is_published
        where a.course_id=l.course_id and a.position<l.position
          and not exists(select 1 from lesson_progress g where g.lesson_id=a.id and g.student_id=me.id))) $$;

alter table lesson_videos enable row level security;
alter table lesson_progress enable row level security;
drop policy if exists v_read on lesson_videos; drop policy if exists g_read on lesson_progress;
create policy v_read on lesson_videos for select to authenticated using (can_access_lesson(lesson_id));
create policy g_read on lesson_progress for select to authenticated using (student_id=auth.uid() or is_staff());

create or replace function public.complete_lesson(p public.lessons.id%type) returns void
language plpgsql security definer set search_path=public as $$
begin
  if not can_access_lesson(p) then raise exception 'Clase bloqueada' using errcode='42501'; end if;
  insert into lesson_progress(student_id,lesson_id) values(auth.uid(),p) on conflict do nothing;
end $$;

create or replace function public.save_lesson_video(p public.lessons.id%type, p_url text, p_description text, p_published boolean)
returns void language plpgsql security definer set search_path=public as $$
begin
  if not coalesce(can_manage_lesson(p),false) then raise exception 'No autorizado' using errcode='42501'; end if;
  insert into lesson_videos values(p,p_url,p_description,p_published)
  on conflict(lesson_id) do update set video_url=excluded.video_url, description=excluded.description, is_published=excluded.is_published;
end $$;
commit;
