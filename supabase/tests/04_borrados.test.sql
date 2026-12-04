-- supabase/tests/04_borrados.test.sql
-- Puntos 1 a 3: borrados con claves compuestas, coherencia de tasks.workspace_id,
-- projects.current_phase_id y actividad.
-- Se escriben ANTES de la migración 0003: con 0001+0002, fallan.

\set ON_ERROR_STOP on

insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'ana@example.com'),
  ('22222222-2222-2222-2222-222222222222', 'beto@example.com');

do $r$ begin
  if not exists (select 1 from pg_roles where rolname = 'app_user') then create role app_user login; end if;
end $r$;
grant usage on schema public to app_user;
grant select, insert, update, delete on all tables in schema public to app_user;
grant execute on all functions in schema public to app_user;
grant usage on schema auth to app_user;
grant select on auth.users to app_user;

set role app_user;
set test.user_id = '11111111-1111-1111-1111-111111111111';

insert into public.workspaces (id, owner_id, name) values
  ('a0000000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'Ana');
insert into public.people (id, workspace_id, name, kind, is_self) values
  ('a1000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', 'Ana', 'yo', true),
  ('a1000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000001', 'Hugo', 'colaborador', false);
insert into public.projects (id, workspace_id, name) values
  ('a2000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', 'Tienda'),
  ('a2000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000001', 'Otro');
insert into public.phases (id, project_id, name, position) values
  ('a3000000-0000-0000-0000-000000000001', 'a2000000-0000-0000-0000-000000000001', 'Construcción', 0),
  ('a3000000-0000-0000-0000-000000000002', 'a2000000-0000-0000-0000-000000000002', 'Fase ajena', 0);
insert into public.tasks (id, project_id, phase_id, title, weight, assignee_id, verifier_id) values
  ('a4000000-0000-0000-0000-000000000001', 'a2000000-0000-0000-0000-000000000001',
   'a3000000-0000-0000-0000-000000000001', 'A', 5,
   'a1000000-0000-0000-0000-000000000002', 'a1000000-0000-0000-0000-000000000002');
insert into public.external_items (id, project_id, provider, external_id, external_type, title, task_id) values
  ('a5000000-0000-0000-0000-000000000001', 'a2000000-0000-0000-0000-000000000001', 'github',
   'acme/tienda#1', 'issue', 'Issue 1', 'a4000000-0000-0000-0000-000000000001');
insert into public.activity (id, workspace_id, project_id, task_id, type, summary) values
  ('a6000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001',
   'a2000000-0000-0000-0000-000000000001', 'a4000000-0000-0000-0000-000000000001', 'estado', 'cambio');

-- ---------------------------------------------------------------------------
\echo '=== PUNTO 1: borrados con claves compuestas ==='
-- ---------------------------------------------------------------------------

\echo '--- 1.1 borrar una fase deja phase_id a null y conserva project_id'
delete from public.phases where id = 'a3000000-0000-0000-0000-000000000001';
do $$
declare f uuid; p uuid; w uuid;
begin
  select phase_id, project_id, workspace_id into f, p, w
    from public.tasks where id = 'a4000000-0000-0000-0000-000000000001';
  if p is null then raise exception 'FALLO 1.1: se ha perdido project_id al borrar la fase'; end if;
  if w is null then raise exception 'FALLO 1.1: se ha perdido workspace_id al borrar la fase'; end if;
  if f is not null then raise exception 'FALLO 1.1: phase_id no se ha puesto a null'; end if;
  raise notice 'OK 1.1: la tarea conserva proyecto y espacio, y pierde solo la fase';
end $$;

\echo '--- 1.2 borrar un responsable deja assignee_id y verifier_id a null y conserva workspace_id'
delete from public.people where id = 'a1000000-0000-0000-0000-000000000002';
do $$
declare a uuid; v uuid; w uuid; p uuid;
begin
  select assignee_id, verifier_id, workspace_id, project_id into a, v, w, p
    from public.tasks where id = 'a4000000-0000-0000-0000-000000000001';
  if w is null then raise exception 'FALLO 1.2: se ha perdido workspace_id al borrar la persona'; end if;
  if p is null then raise exception 'FALLO 1.2: se ha perdido project_id al borrar la persona'; end if;
  if a is not null or v is not null then
    raise exception 'FALLO 1.2: responsable o verificador no se han puesto a null';
  end if;
  raise notice 'OK 1.2: la tarea se queda sin responsable pero sigue en su espacio';
end $$;

\echo '--- 1.3 borrar una tarea deja el elemento externo sin vínculo y con su proyecto'
delete from public.tasks where id = 'a4000000-0000-0000-0000-000000000001';
do $$
declare t uuid; p uuid; total integer;
begin
  select task_id, project_id into t, p
    from public.external_items where id = 'a5000000-0000-0000-0000-000000000001';
  if p is null then raise exception 'FALLO 1.3: el elemento externo ha perdido project_id'; end if;
  if t is not null then raise exception 'FALLO 1.3: el vínculo con la tarea no se ha limpiado'; end if;

  select count(*) into total from public.activity
    where id = 'a6000000-0000-0000-0000-000000000001' and task_id is null and project_id is not null;
  if total <> 1 then
    raise exception 'FALLO 1.3: la actividad no ha conservado su proyecto al borrar la tarea';
  end if;
  raise notice 'OK 1.3: el elemento externo y la actividad sobreviven al borrado de la tarea';
end $$;

\echo '--- 1.4 no quedan claves simples de 0001 duplicando la acción de borrado'
do $$
declare duplicadas integer;
begin
  select count(*) into duplicadas
  from pg_constraint c
  where c.contype = 'f'
    and c.conrelid = 'public.tasks'::regclass
    and array_length(c.conkey, 1) = 1
    and c.conname in ('tasks_phase_id_fkey', 'tasks_assignee_id_fkey',
                      'tasks_verifier_id_fkey', 'tasks_verified_by_fkey');
  if duplicadas > 0 then
    raise exception 'FALLO 1.4: quedan % claves simples de 0001 sobre columnas ya cubiertas', duplicadas;
  end if;
  raise notice 'OK 1.4: sin claves simples redundantes sobre tasks';
end $$;

-- ---------------------------------------------------------------------------
\echo '=== PUNTO 2: tasks.workspace_id siempre corresponde a tasks.project_id ==='
-- ---------------------------------------------------------------------------

insert into public.tasks (id, project_id, title, weight) values
  ('a4000000-0000-0000-0000-000000000010', 'a2000000-0000-0000-0000-000000000001', 'B', 3);

\echo '--- 2.1 actualizar workspace_id a mano no puede desalinearlo'
insert into public.workspaces (id, owner_id, name, is_demo) values
  ('a0000000-0000-0000-0000-0000000000de', '11111111-1111-1111-1111-111111111111', 'Demo', true);
do $$
begin
  update public.tasks set workspace_id = 'a0000000-0000-0000-0000-0000000000de'
    where id = 'a4000000-0000-0000-0000-000000000010';
  -- Si el trigger lo recalcula, el valor debe seguir siendo el del proyecto.
  if (select workspace_id from public.tasks where id = 'a4000000-0000-0000-0000-000000000010')
     <> 'a0000000-0000-0000-0000-000000000001' then
    raise exception 'FALLO 2.1: workspace_id quedó desalineado del proyecto';
  end if;
  raise notice 'OK 2.1: workspace_id se recalcula desde el proyecto';
exception when check_violation or foreign_key_violation then
  raise notice 'OK 2.1: la base de datos rechaza desalinear workspace_id';
end $$;

\echo '--- 2.2 mover la tarea de proyecto arrastra el espacio correcto'
update public.tasks set project_id = 'a2000000-0000-0000-0000-000000000002'
  where id = 'a4000000-0000-0000-0000-000000000010';
do $$
declare w uuid;
begin
  select workspace_id into w from public.tasks where id = 'a4000000-0000-0000-0000-000000000010';
  if w <> 'a0000000-0000-0000-0000-000000000001' then
    raise exception 'FALLO 2.2: workspace_id incorrecto tras mover de proyecto';
  end if;
  raise notice 'OK 2.2: al mover de proyecto el espacio sigue siendo el correcto';
end $$;

\echo '--- 2.3 ninguna tarea queda desalineada (invariante global)'
do $$
declare malas integer;
begin
  select count(*) into malas
  from public.tasks t join public.projects p on p.id = t.project_id
  where t.workspace_id <> p.workspace_id;
  if malas > 0 then raise exception 'FALLO 2.3: % tareas desalineadas', malas; end if;
  raise notice 'OK 2.3: invariante tarea/proyecto/espacio intacta';
end $$;

\echo '--- 2.4 sin el trigger, la clave foránea sigue impidiendo el desajuste'
reset role;
alter table public.tasks disable trigger trg_tasks_workspace;
set role app_user;
set test.user_id = '11111111-1111-1111-1111-111111111111';
do $$
begin
  update public.tasks set workspace_id = 'a0000000-0000-0000-0000-0000000000de'
    where id = 'a4000000-0000-0000-0000-000000000010';
  raise exception 'FALLO 2.4: sin trigger se ha podido desalinear workspace_id';
exception when foreign_key_violation then
  raise notice 'OK 2.4: la clave foránea rechaza el desajuste aunque no haya trigger';
end $$;
reset role;
alter table public.tasks enable trigger trg_tasks_workspace;
set role app_user;
set test.user_id = '11111111-1111-1111-1111-111111111111';

-- ---------------------------------------------------------------------------
\echo '=== PUNTO 3: fase actual y coherencia de la actividad ==='
-- ---------------------------------------------------------------------------

\echo '--- 3.1 current_phase_id de otro proyecto se rechaza'
do $$
begin
  update public.projects set current_phase_id = 'a3000000-0000-0000-0000-000000000002'
    where id = 'a2000000-0000-0000-0000-000000000001';
  raise exception 'FALLO 3.1: se ha aceptado una fase de otro proyecto como fase actual';
exception when foreign_key_violation or check_violation then
  raise notice 'OK 3.1: la fase actual debe ser del propio proyecto';
end $$;

\echo '--- 3.2 borrar la fase actual la deja a null sin tocar el proyecto'
insert into public.phases (id, project_id, name, position) values
  ('a3000000-0000-0000-0000-000000000003', 'a2000000-0000-0000-0000-000000000001', 'Fase propia', 1);
update public.projects set current_phase_id = 'a3000000-0000-0000-0000-000000000003'
  where id = 'a2000000-0000-0000-0000-000000000001';
delete from public.phases where id = 'a3000000-0000-0000-0000-000000000003';
do $$
declare f uuid; w uuid;
begin
  select current_phase_id, workspace_id into f, w
    from public.projects where id = 'a2000000-0000-0000-0000-000000000001';
  if f is not null then raise exception 'FALLO 3.2: current_phase_id no se ha limpiado'; end if;
  if w is null then raise exception 'FALLO 3.2: el proyecto ha perdido su espacio'; end if;
  raise notice 'OK 3.2: borrar la fase actual solo limpia la referencia';
end $$;

\echo '--- 3.3 actividad con tarea de otro proyecto se rechaza'
insert into public.tasks (id, project_id, title, weight) values
  ('a4000000-0000-0000-0000-000000000020', 'a2000000-0000-0000-0000-000000000002', 'Ajena', 3);
do $$
begin
  insert into public.activity (workspace_id, project_id, task_id, type, summary)
  values ('a0000000-0000-0000-0000-000000000001', 'a2000000-0000-0000-0000-000000000001',
          'a4000000-0000-0000-0000-000000000020', 'estado', 'cruzada');
  raise exception 'FALLO 3.3: actividad con tarea de otro proyecto aceptada';
exception when foreign_key_violation or check_violation then
  raise notice 'OK 3.3: la tarea de la actividad debe ser del proyecto indicado';
end $$;

\echo '--- 3.4 actividad con tarea pero sin proyecto se rechaza'
do $$
begin
  insert into public.activity (workspace_id, project_id, task_id, type, summary)
  values ('a0000000-0000-0000-0000-000000000001', null,
          'a4000000-0000-0000-0000-000000000020', 'estado', 'sin proyecto');
  raise exception 'FALLO 3.4: actividad con tarea y sin proyecto aceptada';
exception when check_violation or foreign_key_violation then
  raise notice 'OK 3.4: una actividad con tarea debe indicar su proyecto';
end $$;

reset role;
\echo '=== Puntos 1 a 3 superados ==='
