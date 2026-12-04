-- supabase/migrations/20260911_0003_borrados.sql
-- Correcciones sobre 0002:
--  1. ON DELETE SET NULL con lista de columnas: solo se anula el vínculo opcional,
--     nunca project_id ni workspace_id. Se retiran las claves simples de 0001 que
--     estaban tapando el problema.
--  2. tasks.workspace_id garantizado por clave foránea además de por trigger.
--  3. projects.current_phase_id debe ser una fase del propio proyecto;
--     activity.task_id debe ser una tarea de su proyecto, y exige proyecto.
--
-- Requiere PostgreSQL 15 o superior (SET NULL con lista de columnas).

-- ============================== up ==============================

-- ---------------------------------------------------------------------------
-- 1. Claves simples de 0001 que duplicaban la acción de borrado
-- ---------------------------------------------------------------------------

alter table public.tasks          drop constraint if exists tasks_phase_id_fkey;
alter table public.tasks          drop constraint if exists tasks_assignee_id_fkey;
alter table public.tasks          drop constraint if exists tasks_verifier_id_fkey;
alter table public.tasks          drop constraint if exists tasks_verified_by_fkey;
alter table public.external_items drop constraint if exists external_items_task_id_fkey;
alter table public.activity       drop constraint if exists activity_task_id_fkey;
alter table public.projects       drop constraint if exists fk_projects_current_phase;

-- ---------------------------------------------------------------------------
-- 1b. Claves compuestas con lista de columnas en SET NULL
-- ---------------------------------------------------------------------------

alter table public.tasks drop constraint if exists fk_tasks_phase_same_project;
alter table public.tasks
  add constraint fk_tasks_phase_same_project
  foreign key (phase_id, project_id) references public.phases(id, project_id)
  on delete set null (phase_id);

alter table public.tasks drop constraint if exists fk_tasks_assignee_same_workspace;
alter table public.tasks
  add constraint fk_tasks_assignee_same_workspace
  foreign key (assignee_id, workspace_id) references public.people(id, workspace_id)
  on delete set null (assignee_id);

alter table public.tasks drop constraint if exists fk_tasks_verifier_same_workspace;
alter table public.tasks
  add constraint fk_tasks_verifier_same_workspace
  foreign key (verifier_id, workspace_id) references public.people(id, workspace_id)
  on delete set null (verifier_id);

alter table public.tasks drop constraint if exists fk_tasks_verified_by_same_workspace;
alter table public.tasks
  add constraint fk_tasks_verified_by_same_workspace
  foreign key (verified_by, workspace_id) references public.people(id, workspace_id)
  on delete set null (verified_by);

alter table public.external_items drop constraint if exists fk_external_task_same_project;
alter table public.external_items
  add constraint fk_external_task_same_project
  foreign key (task_id, project_id) references public.tasks(id, project_id)
  on delete set null (task_id);

-- ---------------------------------------------------------------------------
-- 2. tasks.workspace_id siempre corresponde a tasks.project_id
-- ---------------------------------------------------------------------------

-- El trigger recalcula ante cualquier actualización, no solo al cambiar de proyecto.
drop trigger if exists trg_tasks_workspace on public.tasks;
create trigger trg_tasks_workspace before insert or update on public.tasks
  for each row execute function public.sync_task_workspace();

-- Y la clave foránea lo garantiza aunque el trigger se desactive o se inserte a pelo.
alter table public.tasks
  add constraint fk_tasks_workspace_matches_project
  foreign key (project_id, workspace_id) references public.projects(id, workspace_id)
  on delete cascade;

-- Lo mismo para el proyecto denormalizado de las dependencias.
drop trigger if exists trg_deps_project on public.task_dependencies;
create trigger trg_deps_project before insert or update on public.task_dependencies
  for each row execute function public.sync_dependency_project();

-- ---------------------------------------------------------------------------
-- 3. Fase actual y coherencia de la actividad
-- ---------------------------------------------------------------------------

-- current_phase_id debe ser una fase de este mismo proyecto.
alter table public.projects
  add constraint fk_projects_current_phase_same_project
  foreign key (current_phase_id, id) references public.phases(id, project_id)
  on delete set null (current_phase_id);

-- activity.task_id debe ser una tarea del proyecto indicado.
alter table public.activity
  add constraint fk_activity_task_same_project
  foreign key (task_id, project_id) references public.tasks(id, project_id)
  on delete set null (task_id);

-- Con MATCH SIMPLE, una actividad con tarea y sin proyecto escaparía a la clave anterior.
alter table public.activity
  add constraint chk_activity_task_needs_project
  check (task_id is null or project_id is not null);

-- ============================== down ==============================
-- alter table public.activity drop constraint chk_activity_task_needs_project;
-- alter table public.activity drop constraint fk_activity_task_same_project;
-- alter table public.projects drop constraint fk_projects_current_phase_same_project;
-- alter table public.tasks drop constraint fk_tasks_workspace_matches_project;
-- (y restaurar las claves de 0001/0002 si se revierte esta migración)
