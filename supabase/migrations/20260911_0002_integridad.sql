-- supabase/migrations/20260911_0002_integridad.sql
-- Correcciones sobre 0001:
--  1. Importación atómica e idempotente (función transaccional con bloqueo por proyecto).
--  2. Retirada de verificación al cambiar el alcance, con motivo y registro.
--  3. Primer acceso idempotente (ensure_workspace).
--  4. Integridad referencial cruzada entre proyecto, espacio y elementos vinculados.

-- ============================== up ==============================

-- ---------------------------------------------------------------------------
-- 4. Integridad referencial
-- ---------------------------------------------------------------------------

-- Claves compuestas: permiten exigir "mismo proyecto" / "mismo espacio" de forma declarativa.
alter table public.projects add constraint uq_projects_id_workspace unique (id, workspace_id);
alter table public.phases   add constraint uq_phases_id_project     unique (id, project_id);
alter table public.people   add constraint uq_people_id_workspace   unique (id, workspace_id);
alter table public.tasks    add constraint uq_tasks_id_project      unique (id, project_id);

-- Las tareas heredan el espacio de su proyecto para poder validar responsables.
alter table public.tasks add column if not exists workspace_id uuid;

update public.tasks t
set workspace_id = p.workspace_id
from public.projects p
where p.id = t.project_id and t.workspace_id is null;

create or replace function public.sync_task_workspace()
returns trigger language plpgsql as $$
begin
  select workspace_id into new.workspace_id from public.projects where id = new.project_id;
  if new.workspace_id is null then
    raise exception 'proyecto inexistente para la tarea' using errcode = '23503';
  end if;
  return new;
end $$;

create trigger trg_tasks_workspace before insert or update of project_id on public.tasks
  for each row execute function public.sync_task_workspace();

alter table public.tasks alter column workspace_id set not null;

-- La fase debe ser del mismo proyecto.
alter table public.tasks
  add constraint fk_tasks_phase_same_project
  foreign key (phase_id, project_id) references public.phases(id, project_id) on delete set null;

-- Responsable, verificador y firmante deben ser del mismo espacio de trabajo.
alter table public.tasks
  add constraint fk_tasks_assignee_same_workspace
  foreign key (assignee_id, workspace_id) references public.people(id, workspace_id) on delete set null;
alter table public.tasks
  add constraint fk_tasks_verifier_same_workspace
  foreign key (verifier_id, workspace_id) references public.people(id, workspace_id) on delete set null;
alter table public.tasks
  add constraint fk_tasks_verified_by_same_workspace
  foreign key (verified_by, workspace_id) references public.people(id, workspace_id) on delete set null;

-- Las dependencias solo existen dentro de un mismo proyecto.
alter table public.task_dependencies add column if not exists project_id uuid;

update public.task_dependencies d
set project_id = t.project_id
from public.tasks t
where t.id = d.task_id and d.project_id is null;

create or replace function public.sync_dependency_project()
returns trigger language plpgsql as $$
begin
  select project_id into new.project_id from public.tasks where id = new.task_id;
  return new;
end $$;

create trigger trg_deps_project before insert or update on public.task_dependencies
  for each row execute function public.sync_dependency_project();

alter table public.task_dependencies alter column project_id set not null;
alter table public.task_dependencies
  add constraint fk_deps_task_same_project
  foreign key (task_id, project_id) references public.tasks(id, project_id) on delete cascade;
alter table public.task_dependencies
  add constraint fk_deps_target_same_project
  foreign key (depends_on_task_id, project_id) references public.tasks(id, project_id) on delete cascade;

-- Actividad e integraciones: el proyecto debe pertenecer al espacio indicado.
alter table public.activity
  add constraint fk_activity_project_same_workspace
  foreign key (project_id, workspace_id) references public.projects(id, workspace_id) on delete cascade;
alter table public.integrations
  add constraint fk_integrations_project_same_workspace
  foreign key (project_id, workspace_id) references public.projects(id, workspace_id) on delete cascade;

-- Elemento externo: la tarea vinculada debe ser del mismo proyecto.
alter table public.external_items
  add constraint fk_external_task_same_project
  foreign key (task_id, project_id) references public.tasks(id, project_id) on delete set null;

-- ---------------------------------------------------------------------------
-- 3. Un único espacio principal por usuario
-- ---------------------------------------------------------------------------

create unique index uq_workspace_main_per_owner
  on public.workspaces(owner_id) where not is_demo;

create unique index uq_templates_builtin_name
  on public.templates(workspace_id, name) where is_builtin;

-- ---------------------------------------------------------------------------
-- 2. Retirada de verificación al cambiar el alcance
-- ---------------------------------------------------------------------------

alter table public.tasks add column if not exists verification_retired_reason text;

create or replace function public.retire_verification_on_scope_change()
returns trigger language plpgsql as $$
declare
  motivo text;
begin
  -- Solo actúa si la tarea estaba verificada y la propia sentencia no toca la verificación.
  if old.verified_at is null then return new; end if;
  if new.verified_at is distinct from old.verified_at then return new; end if;

  if new.acceptance_criteria is distinct from old.acceptance_criteria then
    motivo := 'cambiaron los criterios de aceptación';
  elsif new.weight is distinct from old.weight then
    motivo := format('cambió el peso de %s a %s', old.weight, new.weight);
  elsif new.title is distinct from old.title then
    motivo := 'cambió el título';
  elsif new.description is distinct from old.description then
    motivo := 'cambió la descripción';
  elsif new.category is distinct from old.category then
    motivo := 'cambió la categoría de avance';
  elsif new.status is distinct from old.status then
    motivo := format('el estado pasó a %s', new.status);
  end if;

  if motivo is not null then
    new.verified_at := null;
    new.verified_by := null;
    new.verification_retired_reason := motivo;
  end if;

  return new;
end $$;

create trigger trg_tasks_retire_verification before update on public.tasks
  for each row execute function public.retire_verification_on_scope_change();

-- Registro en el historial de cada retirada.
create or replace function public.log_verification_retired()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if old.verified_at is not null and new.verified_at is null then
    insert into public.activity (workspace_id, project_id, task_id, type, summary, meta)
    values (
      new.workspace_id,
      new.project_id,
      new.id,
      'verificacion_retirada',
      format('Verificación retirada de "%s": %s', new.title,
             coalesce(new.verification_retired_reason, 'cambio en la tarea')),
      jsonb_build_object('reason', new.verification_retired_reason)
    );
  end if;
  return null;
end $$;

create trigger trg_tasks_log_retired after update on public.tasks
  for each row execute function public.log_verification_retired();

-- Cambios estructurales en el checklist y alta de dependencias: también retiran la verificación.
-- Marcar o desmarcar un punto NO la retira: no altera el alcance.
create or replace function public.retire_verification_from_child()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  objetivo uuid;
  motivo text;
begin
  if tg_table_name = 'checklist_items' then
    objetivo := coalesce(new.task_id, old.task_id);
    if tg_op = 'UPDATE' and new.label is not distinct from old.label then
      return null; -- solo cambió 'done'
    end if;
    motivo := 'cambió el checklist';
  else
    objetivo := coalesce(new.task_id, old.task_id);
    if tg_op = 'DELETE' then
      return null; -- quitar una dependencia no amplía el alcance
    end if;
    motivo := 'se añadió una dependencia';
  end if;

  update public.tasks
  set verified_at = null,
      verified_by = null,
      verification_retired_reason = motivo
  where id = objetivo and verified_at is not null;

  return null;
end $$;

create trigger trg_checklist_retire after insert or update or delete on public.checklist_items
  for each row execute function public.retire_verification_from_child();

create trigger trg_deps_retire after insert or delete on public.task_dependencies
  for each row execute function public.retire_verification_from_child();

-- ---------------------------------------------------------------------------
-- 3. Primer acceso idempotente
-- ---------------------------------------------------------------------------

create or replace function public.ensure_workspace(
  p_workspace_name text,
  p_person_name text,
  p_email text,
  p_templates jsonb
)
returns table (workspace_id uuid, person_id uuid, workspace_name text)
language plpgsql security invoker as $$
declare
  ws_id uuid;
  ws_name text;
  self_id uuid;
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'sin sesión' using errcode = '42501';
  end if;

  -- Serializa los primeros accesos simultáneos del mismo usuario.
  perform pg_advisory_xact_lock(hashtext('ensure_workspace:' || uid::text));

  insert into public.workspaces (owner_id, name)
  values (uid, coalesce(nullif(p_workspace_name, ''), 'Mi espacio'))
  on conflict do nothing;

  select w.id, w.name into ws_id, ws_name
  from public.workspaces w
  where w.owner_id = uid and not w.is_demo;

  if ws_id is null then
    raise exception 'no se pudo obtener el espacio de trabajo' using errcode = 'P0002';
  end if;

  insert into public.people (workspace_id, name, kind, email, is_self)
  values (ws_id, coalesce(nullif(p_person_name, ''), 'Yo'), 'yo', nullif(p_email, ''), true)
  on conflict do nothing;

  select p.id into self_id
  from public.people p
  where p.workspace_id = ws_id and p.is_self;

  if self_id is null then
    raise exception 'no se pudo obtener la ficha propia' using errcode = 'P0002';
  end if;

  if p_templates is not null and jsonb_typeof(p_templates) = 'array' then
    insert into public.templates (workspace_id, name, description, data, is_builtin)
    select ws_id, t->>'name', coalesce(t->>'description', ''), t->'data', true
    from jsonb_array_elements(p_templates) as t
    on conflict do nothing;
  end if;

  return query select ws_id, self_id, ws_name;
end $$;

-- ---------------------------------------------------------------------------
-- 1. Importación atómica e idempotente
-- ---------------------------------------------------------------------------

create or replace function public.import_external_items(
  p_project_id uuid,
  p_provider text,
  p_items jsonb,
  p_create_tasks boolean default false
)
returns jsonb
language plpgsql security invoker as $$
declare
  item jsonb;
  fila record;
  nueva_tarea uuid;
  creados integer := 0;
  actualizados integer := 0;
  sin_cambios integer := 0;
  tareas integer := 0;
  revisables integer := 0;
  vistos text[] := array[]::text[];
  ext_id text;
  estado_sugerido text;
begin
  if not public.owns_project(p_project_id) then
    raise exception 'proyecto ajeno o inexistente' using errcode = '42501';
  end if;

  if p_provider not in ('github', 'trello') then
    raise exception 'proveedor no soportado: %', p_provider using errcode = '23514';
  end if;

  -- Dos importaciones simultáneas del mismo proyecto y proveedor se ejecutan en serie.
  perform pg_advisory_xact_lock(hashtext('import:' || p_project_id::text || ':' || p_provider));

  for item in select * from jsonb_array_elements(coalesce(p_items, '[]'::jsonb))
  loop
    ext_id := item->>'external_id';
    if ext_id is null or btrim(ext_id) = '' then
      raise exception 'elemento externo sin identificador' using errcode = '23502';
    end if;

    -- Un mismo lote puede traer repeticiones: se ignoran las posteriores.
    if ext_id = any(vistos) then
      continue;
    end if;
    vistos := vistos || ext_id;

    select * into fila
    from public.external_items e
    where e.project_id = p_project_id and e.provider = p_provider and e.external_id = ext_id
    for update;

    if not found then
      nueva_tarea := null;

      if p_create_tasks then
        -- Un "Done" o un issue cerrado entra como revisión, nunca como completada.
        estado_sugerido := case
          when p_provider = 'github' and lower(coalesce(item->>'external_state', '')) = 'closed'
            then 'en_revision'
          when p_provider = 'trello' and lower(coalesce(item->>'external_state', '')) in
            ('done', 'hecho', 'review', 'revisión', 'revision') then 'en_revision'
          when p_provider = 'trello' and lower(coalesce(item->>'external_state', '')) in
            ('doing', 'en curso', 'in progress') then 'en_curso'
          else 'pendiente'
        end;

        insert into public.tasks (project_id, title, description, status, weight, category, external_url)
        values (
          p_project_id,
          coalesce(nullif(item->>'title', ''), '(sin título)'),
          format('Importado de %s el %s.', p_provider, to_char(now(), 'YYYY-MM-DD')),
          estado_sugerido,
          3,
          'construccion',
          item->>'external_url'
        )
        returning id into nueva_tarea;

        tareas := tareas + 1;
        if estado_sugerido = 'en_revision' then revisables := revisables + 1; end if;
      end if;

      -- La tarea y su registro externo nacen en la misma transacción: o los dos, o ninguno.
      insert into public.external_items (
        project_id, provider, external_id, external_type, external_state,
        external_url, title, task_id, raw, synced_at)
      values (
        p_project_id, p_provider, ext_id,
        coalesce(item->>'external_type', 'desconocido'),
        item->>'external_state',
        item->>'external_url',
        coalesce(nullif(item->>'title', ''), '(sin título)'),
        nueva_tarea,
        coalesce(item->'raw', '{}'::jsonb),
        now());

      creados := creados + 1;

    elsif fila.external_state is distinct from (item->>'external_state')
       or fila.title is distinct from coalesce(nullif(item->>'title', ''), '(sin título)')
       or fila.external_url is distinct from (item->>'external_url') then

      update public.external_items
      set external_state = item->>'external_state',
          title = coalesce(nullif(item->>'title', ''), '(sin título)'),
          external_url = item->>'external_url',
          raw = coalesce(item->'raw', '{}'::jsonb),
          synced_at = now()
      where id = fila.id;

      actualizados := actualizados + 1;
      if lower(coalesce(item->>'external_state', '')) in ('closed', 'done', 'hecho') then
        revisables := revisables + 1;
      end if;
    else
      update public.external_items set synced_at = now() where id = fila.id;
      sin_cambios := sin_cambios + 1;
    end if;
  end loop;

  insert into public.integrations (workspace_id, project_id, provider, status, last_synced_at, last_error)
  select p.workspace_id, p_project_id, p_provider, 'conectado', now(), null
  from public.projects p where p.id = p_project_id
  on conflict (project_id, provider) do update
    set status = 'conectado', last_synced_at = now(), last_error = null;

  return jsonb_build_object(
    'created', creados,
    'updated', actualizados,
    'unchanged', sin_cambios,
    'tasks_created', tareas,
    'review_suggestions', revisables
  );
end $$;

-- ============================== down ==============================
-- drop function if exists public.import_external_items(uuid, text, jsonb, boolean);
-- drop function if exists public.ensure_workspace(text, text, text, jsonb);
-- drop trigger if exists trg_deps_retire on public.task_dependencies;
-- drop trigger if exists trg_checklist_retire on public.checklist_items;
-- drop trigger if exists trg_tasks_log_retired on public.tasks;
-- drop trigger if exists trg_tasks_retire_verification on public.tasks;
-- (el resto de restricciones se revierte con ALTER TABLE ... DROP CONSTRAINT)
