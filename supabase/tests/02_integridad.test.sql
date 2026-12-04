-- supabase/tests/02_integridad.test.sql
-- Pruebas negativas con dos usuarios: integridad referencial, retirada de verificación
-- e importación atómica e idempotente.
-- Se escriben ANTES de las correcciones: con la migración 0001 sola, fallan.

\set ON_ERROR_STOP on

insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'ana@example.com'),
  ('22222222-2222-2222-2222-222222222222', 'beto@example.com');

do $r$ begin if not exists (select 1 from pg_roles where rolname = 'app_user') then create role app_user login; end if; end $r$;
grant usage on schema public to app_user;
grant select, insert, update, delete on all tables in schema public to app_user;
grant execute on all functions in schema public to app_user;
grant usage on schema auth to app_user;
grant select on auth.users to app_user;

-- ---------------------------------------------------------------------------
-- Datos de Ana
-- ---------------------------------------------------------------------------
set role app_user;
set test.user_id = '11111111-1111-1111-1111-111111111111';

insert into public.workspaces (id, owner_id, name) values
  ('a0000000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'Ana');
insert into public.people (id, workspace_id, name, kind, is_self) values
  ('a1000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', 'Ana', 'yo', true);
insert into public.projects (id, workspace_id, name) values
  ('a2000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', 'Tienda'),
  ('a2000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000001', 'Otro proyecto');
insert into public.phases (id, project_id, name, position) values
  ('a3000000-0000-0000-0000-000000000001', 'a2000000-0000-0000-0000-000000000001', 'Construcción', 0),
  ('a3000000-0000-0000-0000-000000000002', 'a2000000-0000-0000-0000-000000000002', 'Fase ajena', 0);
insert into public.tasks (id, project_id, title, weight) values
  ('a4000000-0000-0000-0000-000000000001', 'a2000000-0000-0000-0000-000000000001', 'A', 5),
  ('a4000000-0000-0000-0000-000000000002', 'a2000000-0000-0000-0000-000000000001', 'B', 3),
  ('a4000000-0000-0000-0000-000000000003', 'a2000000-0000-0000-0000-000000000002', 'Tarea de otro proyecto', 3);

-- Datos de Beto
set test.user_id = '22222222-2222-2222-2222-222222222222';
insert into public.workspaces (id, owner_id, name) values
  ('b0000000-0000-0000-0000-000000000001', '22222222-2222-2222-2222-222222222222', 'Beto');
insert into public.people (id, workspace_id, name, kind, is_self) values
  ('b1000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000001', 'Beto', 'yo', true);

set test.user_id = '11111111-1111-1111-1111-111111111111';

-- ---------------------------------------------------------------------------
\echo '=== BLOQUE 4: integridad referencial ==='
-- ---------------------------------------------------------------------------

\echo '--- 4.1 fase de otro proyecto'
do $$
begin
  update public.tasks set phase_id = 'a3000000-0000-0000-0000-000000000002'
    where id = 'a4000000-0000-0000-0000-000000000001';
  raise exception 'FALLO 4.1: una tarea acepta una fase de otro proyecto';
exception when foreign_key_violation or check_violation then
  raise notice 'OK 4.1: fase de otro proyecto rechazada';
end $$;

\echo '--- 4.2 responsable de otro espacio de trabajo'
do $$
begin
  update public.tasks set assignee_id = 'b1000000-0000-0000-0000-000000000001'
    where id = 'a4000000-0000-0000-0000-000000000001';
  raise exception 'FALLO 4.2: responsable de otro espacio aceptado';
exception when foreign_key_violation or check_violation then
  raise notice 'OK 4.2: responsable ajeno rechazado';
end $$;

\echo '--- 4.3 verificador de otro espacio de trabajo'
do $$
begin
  update public.tasks set verifier_id = 'b1000000-0000-0000-0000-000000000001'
    where id = 'a4000000-0000-0000-0000-000000000001';
  raise exception 'FALLO 4.3: verificador de otro espacio aceptado';
exception when foreign_key_violation or check_violation then
  raise notice 'OK 4.3: verificador ajeno rechazado';
end $$;

\echo '--- 4.4 actividad apuntando a un proyecto de otro espacio'
do $$
begin
  insert into public.activity (workspace_id, project_id, type, summary)
  values ('a0000000-0000-0000-0000-000000000001', 'a2000000-0000-0000-0000-000000000001', 'x', 'ok');
  -- esta sí debe pasar; la siguiente no
  insert into public.activity (workspace_id, project_id, type, summary)
  values ('a0000000-0000-0000-0000-000000000001', null, 'x', 'ok');
  raise notice 'OK 4.4a: actividad coherente aceptada';
end $$;

do $$
begin
  insert into public.activity (workspace_id, project_id, type, summary)
  values ('b0000000-0000-0000-0000-000000000001', 'a2000000-0000-0000-0000-000000000001', 'x', 'cruzada');
  raise exception 'FALLO 4.4: actividad con espacio y proyecto cruzados aceptada';
exception when check_violation or insufficient_privilege then
  raise notice 'OK 4.4: actividad cruzada rechazada';
end $$;

\echo '--- 4.5 integración con espacio y proyecto cruzados'
do $$
begin
  insert into public.integrations (workspace_id, project_id, provider)
  values ('b0000000-0000-0000-0000-000000000001', 'a2000000-0000-0000-0000-000000000001', 'github');
  raise exception 'FALLO 4.5: integración cruzada aceptada';
exception when check_violation or insufficient_privilege then
  raise notice 'OK 4.5: integración cruzada rechazada';
end $$;

\echo '--- 4.6 elemento externo vinculado a una tarea de otro proyecto'
do $$
begin
  insert into public.external_items (project_id, provider, external_id, external_type, title, task_id)
  values ('a2000000-0000-0000-0000-000000000001', 'github', 'acme/x#1', 'issue', 'Cruzado',
          'a4000000-0000-0000-0000-000000000003');
  raise exception 'FALLO 4.6: elemento externo vinculado a tarea de otro proyecto';
exception when foreign_key_violation or check_violation then
  raise notice 'OK 4.6: vínculo externo cruzado rechazado';
end $$;

\echo '--- 4.7 dependencia entre tareas de proyectos distintos'
do $$
begin
  insert into public.task_dependencies (task_id, depends_on_task_id)
  values ('a4000000-0000-0000-0000-000000000001', 'a4000000-0000-0000-0000-000000000003');
  raise exception 'FALLO 4.7: dependencia entre proyectos distintos aceptada';
exception when check_violation or foreign_key_violation then
  raise notice 'OK 4.7: dependencia entre proyectos rechazada';
end $$;

-- ---------------------------------------------------------------------------
\echo '=== BLOQUE 2: retirada de verificación al cambiar el alcance ==='
-- ---------------------------------------------------------------------------

update public.tasks set status = 'completada' where id = 'a4000000-0000-0000-0000-000000000001';
update public.tasks set verified_at = now(), verified_by = 'a1000000-0000-0000-0000-000000000001'
  where id = 'a4000000-0000-0000-0000-000000000001';

\echo '--- 2.1 cambiar criterios de aceptación retira la verificación'
update public.tasks set acceptance_criteria = 'Criterios nuevos'
  where id = 'a4000000-0000-0000-0000-000000000001';
do $$
declare v timestamptz; motivo text;
begin
  select verified_at, verification_retired_reason into v, motivo
    from public.tasks where id = 'a4000000-0000-0000-0000-000000000001';
  if v is not null then
    raise exception 'FALLO 2.1: sigue verificada tras cambiar los criterios';
  end if;
  if motivo is null then
    raise exception 'FALLO 2.1: no se ha registrado el motivo de la retirada';
  end if;
  raise notice 'OK 2.1: verificación retirada con motivo (%)', motivo;
end $$;

do $$
declare registros integer;
begin
  select count(*) into registros from public.activity
    where task_id = 'a4000000-0000-0000-0000-000000000001' and type = 'verificacion_retirada';
  if registros = 0 then
    raise exception 'FALLO 2.1b: la retirada no aparece en el historial';
  end if;
  raise notice 'OK 2.1b: la retirada queda registrada en el historial';
end $$;

\echo '--- 2.2 añadir un punto al checklist retira la verificación'
update public.tasks set verified_at = now(), verified_by = 'a1000000-0000-0000-0000-000000000001',
  verification_retired_reason = null
  where id = 'a4000000-0000-0000-0000-000000000001';
insert into public.checklist_items (task_id, label) values
  ('a4000000-0000-0000-0000-000000000001', 'Paso nuevo');
do $$
declare v timestamptz;
begin
  select verified_at into v from public.tasks where id = 'a4000000-0000-0000-0000-000000000001';
  if v is not null then
    raise exception 'FALLO 2.2: sigue verificada tras ampliar el checklist';
  end if;
  raise notice 'OK 2.2: ampliar el checklist retira la verificación';
end $$;

\echo '--- 2.3 añadir una dependencia retira la verificación'
update public.tasks set status = 'completada', verified_at = now(),
  verified_by = 'a1000000-0000-0000-0000-000000000001', verification_retired_reason = null
  where id = 'a4000000-0000-0000-0000-000000000001';
insert into public.task_dependencies (task_id, depends_on_task_id)
  values ('a4000000-0000-0000-0000-000000000001', 'a4000000-0000-0000-0000-000000000002');
do $$
declare v timestamptz;
begin
  select verified_at into v from public.tasks where id = 'a4000000-0000-0000-0000-000000000001';
  if v is not null then
    raise exception 'FALLO 2.3: sigue verificada tras añadir una dependencia';
  end if;
  raise notice 'OK 2.3: añadir una dependencia retira la verificación';
end $$;

\echo '--- 2.4 marcar un punto del checklist NO retira la verificación'
update public.tasks set status = 'completada', verified_at = now(),
  verified_by = 'a1000000-0000-0000-0000-000000000001', verification_retired_reason = null
  where id = 'a4000000-0000-0000-0000-000000000001';
update public.checklist_items set done = true
  where task_id = 'a4000000-0000-0000-0000-000000000001';
do $$
declare v timestamptz;
begin
  select verified_at into v from public.tasks where id = 'a4000000-0000-0000-0000-000000000001';
  if v is null then
    raise exception 'FALLO 2.4: marcar un punto ha retirado la verificación';
  end if;
  raise notice 'OK 2.4: marcar puntos del checklist no toca la verificación';
end $$;

-- ---------------------------------------------------------------------------
\echo '=== BLOQUE 3: primer acceso idempotente ==='
-- ---------------------------------------------------------------------------

\echo '--- 3.1 ensure_workspace dos veces no duplica nada'
do $$
declare
  r1 record; r2 record; espacios integer; propias integer; plantillas integer;
begin
  select * into r1 from public.ensure_workspace(
    'Mi espacio', 'Ana', 'ana@example.com',
    '[{"name":"Ecommerce","description":"d","data":{"version":1,"phases":[],"tasks":[]}}]'::jsonb);
  select * into r2 from public.ensure_workspace(
    'Mi espacio', 'Ana', 'ana@example.com',
    '[{"name":"Ecommerce","description":"d","data":{"version":1,"phases":[],"tasks":[]}}]'::jsonb);

  if r1.workspace_id <> r2.workspace_id then
    raise exception 'FALLO 3.1: se han creado dos espacios distintos';
  end if;

  select count(*) into espacios from public.workspaces
    where owner_id = '11111111-1111-1111-1111-111111111111' and not is_demo;
  select count(*) into propias from public.people
    where workspace_id = r1.workspace_id and is_self;
  select count(*) into plantillas from public.templates
    where workspace_id = r1.workspace_id and is_builtin;

  if espacios <> 1 then raise exception 'FALLO 3.1: % espacios principales', espacios; end if;
  if propias <> 1 then raise exception 'FALLO 3.1: % fichas propias', propias; end if;
  if plantillas <> 1 then raise exception 'FALLO 3.1: % plantillas iniciales', plantillas; end if;
  raise notice 'OK 3.1: el primer acceso es idempotente';
end $$;

\echo '--- 3.2 insertar un segundo espacio principal a mano está prohibido'
do $$
begin
  insert into public.workspaces (owner_id, name)
  values ('11111111-1111-1111-1111-111111111111', 'Duplicado');
  raise exception 'FALLO 3.2: se ha creado un segundo espacio principal';
exception when unique_violation then
  raise notice 'OK 3.2: la base de datos impide un segundo espacio principal';
end $$;

-- ---------------------------------------------------------------------------
\echo '=== BLOQUE 1: importación atómica e idempotente ==='
-- ---------------------------------------------------------------------------

\echo '--- 1.1 importar dos veces no duplica elementos ni tareas'
do $$
declare
  lote jsonb := '[
    {"external_id":"acme/tienda#42","external_type":"issue","external_state":"open",
     "external_url":"https://github.com/acme/tienda/issues/42","title":"Arreglar checkout","raw":{}},
    {"external_id":"acme/tienda#43","external_type":"pull_request","external_state":"closed",
     "external_url":"https://github.com/acme/tienda/pull/43","title":"Refactor pagos","raw":{}}
  ]'::jsonb;
  r1 jsonb; r2 jsonb;
  elementos integer; tareas integer;
begin
  r1 := public.import_external_items('a2000000-0000-0000-0000-000000000001', 'github', lote, true);
  r2 := public.import_external_items('a2000000-0000-0000-0000-000000000001', 'github', lote, true);

  select count(*) into elementos from public.external_items
    where project_id = 'a2000000-0000-0000-0000-000000000001' and provider = 'github';
  select count(*) into tareas from public.tasks
    where project_id = 'a2000000-0000-0000-0000-000000000001'
      and external_url like 'https://github.com/acme/tienda%';

  if elementos <> 2 then raise exception 'FALLO 1.1: % elementos externos', elementos; end if;
  if tareas <> 2 then raise exception 'FALLO 1.1: % tareas creadas (esperadas 2)', tareas; end if;
  if (r2->>'created')::int <> 0 then
    raise exception 'FALLO 1.1: la segunda importación dice haber creado %', r2->>'created';
  end if;
  if (r2->>'tasks_created')::int <> 0 then
    raise exception 'FALLO 1.1: la segunda importación ha creado tareas';
  end if;
  raise notice 'OK 1.1: importación idempotente (%, %)', r1->>'created', r2->>'created';
end $$;

\echo '--- 1.2 un fallo parcial no deja tareas huérfanas'
do $$
declare
  antes integer; despues integer;
  lote_malo jsonb := '[
    {"external_id":"acme/tienda#99","external_type":"issue","external_state":"open",
     "external_url":"https://github.com/acme/tienda/issues/99","title":"Buena","raw":{}},
    {"external_id":null,"external_type":"issue","external_state":"open",
     "external_url":null,"title":"Rompe la importación","raw":{}}
  ]'::jsonb;
begin
  select count(*) into antes from public.tasks
    where project_id = 'a2000000-0000-0000-0000-000000000001';
  begin
    perform public.import_external_items(
      'a2000000-0000-0000-0000-000000000001', 'github', lote_malo, true);
    raise exception 'FALLO 1.2: el lote con un elemento inválido no ha fallado';
  exception when not_null_violation or check_violation or invalid_text_representation then
    null;
  end;
  select count(*) into despues from public.tasks
    where project_id = 'a2000000-0000-0000-0000-000000000001';
  if antes <> despues then
    raise exception 'FALLO 1.2: han quedado % tareas huérfanas', despues - antes;
  end if;
  raise notice 'OK 1.2: el fallo parcial revierte la importación completa';
end $$;

\echo '--- 1.3 importar sobre un proyecto ajeno está prohibido'
set test.user_id = '22222222-2222-2222-2222-222222222222';
do $$
begin
  perform public.import_external_items(
    'a2000000-0000-0000-0000-000000000001', 'github', '[]'::jsonb, false);
  raise exception 'FALLO 1.3: otro usuario ha podido importar en un proyecto ajeno';
exception when insufficient_privilege then
  raise notice 'OK 1.3: la importación comprueba la propiedad del proyecto';
end $$;

reset role;
\echo '=== Bloques 1 a 4 superados ==='
