-- supabase/tests/01_schema.test.sql
-- Comprueba en Postgres real: restricciones, dependencias circulares,
-- antiduplicados de importación y aislamiento por RLS.
-- Ejecutar con: psql -v ON_ERROR_STOP=1 -f 00_harness.sql -f ../migrations/... -f 01_schema.test.sql

\set ON_ERROR_STOP on

-- Dos usuarios distintos
insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'ana@example.com'),
  ('22222222-2222-2222-2222-222222222222', 'beto@example.com');

-- El rol de aplicación no es superusuario, así que la RLS le aplica.
do $r$ begin if not exists (select 1 from pg_roles where rolname = 'app_user') then create role app_user login; end if; end $r$;
grant usage on schema public to app_user;
grant select, insert, update, delete on all tables in schema public to app_user;
grant execute on all functions in schema public to app_user;
grant usage on schema auth to app_user;
grant select on auth.users to app_user;

set role app_user;
set test.user_id = '11111111-1111-1111-1111-111111111111';

insert into public.workspaces (id, owner_id, name) values
  ('aaaaaaaa-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'Espacio de Ana');

insert into public.people (id, workspace_id, name, kind, is_self) values
  ('bbbbbbbb-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001', 'Ana', 'yo', true);

insert into public.projects (id, workspace_id, name) values
  ('cccccccc-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001', 'Tienda');

insert into public.tasks (id, project_id, title, weight, category) values
  ('dddddddd-0000-0000-0000-000000000001', 'cccccccc-0000-0000-0000-000000000001', 'A', 5, 'construccion'),
  ('dddddddd-0000-0000-0000-000000000002', 'cccccccc-0000-0000-0000-000000000001', 'B', 3, 'construccion'),
  ('dddddddd-0000-0000-0000-000000000003', 'cccccccc-0000-0000-0000-000000000001', 'C', 3, 'lanzamiento');

\echo '--- 1. Verificar una tarea no completada debe fallar'
do $$
begin
  update public.tasks set verified_at = now()
    where id = 'dddddddd-0000-0000-0000-000000000001';
  raise exception 'FALLO: se ha verificado una tarea no completada';
exception when check_violation then
  raise notice 'OK: la restriccion impide verificar sin completar';
end $$;

\echo '--- 2. Bloquear sin motivo debe fallar'
do $$
begin
  update public.tasks set status = 'bloqueada'
    where id = 'dddddddd-0000-0000-0000-000000000002';
  raise exception 'FALLO: tarea bloqueada sin motivo';
exception when check_violation then
  raise notice 'OK: la restriccion exige motivo de bloqueo';
end $$;

\echo '--- 3. Peso fuera de la escala Fibonacci debe fallar'
do $$
begin
  insert into public.tasks (project_id, title, weight)
  values ('cccccccc-0000-0000-0000-000000000001', 'Peso invalido', 4);
  raise exception 'FALLO: peso 4 aceptado';
exception when check_violation then
  raise notice 'OK: solo se aceptan pesos 1, 2, 3, 5 u 8';
end $$;

\echo '--- 4. Dependencias: cadena valida y ciclo rechazado'
insert into public.task_dependencies (task_id, depends_on_task_id) values
  ('dddddddd-0000-0000-0000-000000000002', 'dddddddd-0000-0000-0000-000000000001'),
  ('dddddddd-0000-0000-0000-000000000003', 'dddddddd-0000-0000-0000-000000000002');

do $$
begin
  insert into public.task_dependencies (task_id, depends_on_task_id)
  values ('dddddddd-0000-0000-0000-000000000001', 'dddddddd-0000-0000-0000-000000000003');
  raise exception 'FALLO: se ha aceptado un ciclo A -> B -> C -> A';
exception when check_violation then
  raise notice 'OK: el trigger rechaza la dependencia circular';
end $$;

do $$
begin
  insert into public.task_dependencies (task_id, depends_on_task_id)
  values ('dddddddd-0000-0000-0000-000000000001', 'dddddddd-0000-0000-0000-000000000001');
  raise exception 'FALLO: autodependencia aceptada';
exception when check_violation then
  raise notice 'OK: una tarea no puede depender de si misma';
end $$;

\echo '--- 5. Importar dos veces no duplica elementos externos'
insert into public.external_items (project_id, provider, external_id, external_type, title)
values ('cccccccc-0000-0000-0000-000000000001', 'github', 'acme/tienda#42', 'issue', 'Arreglar checkout');

insert into public.external_items (project_id, provider, external_id, external_type, title)
values ('cccccccc-0000-0000-0000-000000000001', 'github', 'acme/tienda#42', 'issue', 'Arreglar checkout')
on conflict (project_id, provider, external_id) do nothing;

do $$
declare total integer;
begin
  select count(*) into total from public.external_items
    where external_id = 'acme/tienda#42';
  if total <> 1 then
    raise exception 'FALLO: % filas para el mismo elemento externo', total;
  end if;
  raise notice 'OK: la clave unica evita duplicados al reimportar';
end $$;

\echo '--- 6. Progreso: solo cuentan completadas y verificadas'
update public.tasks set status = 'completada' where id = 'dddddddd-0000-0000-0000-000000000001';
update public.tasks set verified_at = now(), verified_by = 'bbbbbbbb-0000-0000-0000-000000000001'
  where id = 'dddddddd-0000-0000-0000-000000000001';
update public.tasks set status = 'en_revision' where id = 'dddddddd-0000-0000-0000-000000000002';

select
  round(
    100.0 * sum(weight) filter (where status = 'completada' and verified_at is not null)
    / nullif(sum(weight), 0)
  ) as construccion_pct
from public.tasks
where project_id = 'cccccccc-0000-0000-0000-000000000001' and category = 'construccion';

\echo '--- 7. Aislamiento: Beto no ve ni toca los datos de Ana'
set test.user_id = '22222222-2222-2222-2222-222222222222';

do $$
declare visibles integer;
begin
  select count(*) into visibles from public.projects;
  if visibles <> 0 then
    raise exception 'FALLO: otro usuario ve % proyectos ajenos', visibles;
  end if;
  raise notice 'OK: RLS oculta los proyectos de otro usuario';

  select count(*) into visibles from public.tasks;
  if visibles <> 0 then
    raise exception 'FALLO: otro usuario ve % tareas ajenas', visibles;
  end if;
  raise notice 'OK: RLS oculta las tareas de otro usuario';
end $$;

do $$
declare afectadas integer;
begin
  update public.tasks set title = 'Secuestrada';
  get diagnostics afectadas = row_count;
  if afectadas <> 0 then
    raise exception 'FALLO: otro usuario ha modificado % tareas', afectadas;
  end if;
  raise notice 'OK: RLS impide modificar tareas ajenas';
end $$;

do $$
begin
  insert into public.projects (workspace_id, name)
  values ('aaaaaaaa-0000-0000-0000-000000000001', 'Proyecto intruso');
  raise exception 'FALLO: otro usuario ha insertado en un espacio ajeno';
exception when insufficient_privilege then
  raise notice 'OK: RLS impide insertar en el espacio de otro';
end $$;

reset role;
\echo '--- Todas las comprobaciones SQL han pasado'
