-- supabase/migrations/20260909_0001_init.sql
-- Project Control: esquema inicial, índices y RLS.

-- ============================== up ==============================

create extension if not exists "pgcrypto";

-- Espacios de trabajo -------------------------------------------------------
create table public.workspaces (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null default 'Mi espacio',
  is_demo boolean not null default false,
  created_at timestamptz not null default now()
);
create index idx_workspaces_owner on public.workspaces(owner_id);
create unique index uq_workspace_demo_per_owner
  on public.workspaces(owner_id) where is_demo;

-- Responsables (no necesitan cuenta) ---------------------------------------
create table public.people (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  name text not null,
  kind text not null default 'colaborador'
    check (kind in ('yo','colaborador','agente_ia')),
  email text,
  is_self boolean not null default false,
  agent_connection_status text not null default 'no_conectado'
    check (agent_connection_status in ('no_conectado','conectado')),
  created_at timestamptz not null default now()
);
create index idx_people_workspace on public.people(workspace_id);
create unique index uq_people_self on public.people(workspace_id) where is_self;

-- Proyectos -----------------------------------------------------------------
create table public.projects (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  name text not null,
  description text not null default '',
  status text not null default 'planificacion'
    check (status in ('planificacion','desarrollo','pruebas','lanzado','pausado')),
  current_phase_id uuid,
  repo_url text,
  site_url text,
  trello_url text,
  archived_at timestamptz,
  last_activity_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index idx_projects_workspace on public.projects(workspace_id);
create index idx_projects_archived on public.projects(workspace_id, archived_at);

-- Fases personalizables por proyecto ---------------------------------------
create table public.phases (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  name text not null,
  position integer not null default 0,
  created_at timestamptz not null default now()
);
create index idx_phases_project on public.phases(project_id, position);

alter table public.projects
  add constraint fk_projects_current_phase
  foreign key (current_phase_id) references public.phases(id) on delete set null;

-- Tareas --------------------------------------------------------------------
create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  phase_id uuid references public.phases(id) on delete set null,
  title text not null,
  description text not null default '',
  assignee_id uuid references public.people(id) on delete set null,
  verifier_id uuid references public.people(id) on delete set null,
  status text not null default 'pendiente'
    check (status in ('pendiente','en_curso','en_revision','completada','bloqueada')),
  priority text not null default 'media'
    check (priority in ('baja','media','alta','critica')),
  due_date date,
  weight integer not null default 3 check (weight in (1,2,3,5,8)),
  category text not null default 'construccion'
    check (category in ('construccion','lanzamiento')),
  acceptance_criteria text not null default '',
  blocked_reason text,
  verified_at timestamptz,
  verified_by uuid references public.people(id) on delete set null,
  position integer not null default 0,
  external_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint chk_verified_only_when_done
    check (verified_at is null or status = 'completada'),
  constraint chk_blocked_reason
    check (status <> 'bloqueada' or (blocked_reason is not null and length(btrim(blocked_reason)) > 0))
);
create index idx_tasks_project on public.tasks(project_id);
create index idx_tasks_assignee on public.tasks(assignee_id);
create index idx_tasks_status on public.tasks(project_id, status);
create index idx_tasks_phase on public.tasks(phase_id);

-- Dependencias --------------------------------------------------------------
create table public.task_dependencies (
  task_id uuid not null references public.tasks(id) on delete cascade,
  depends_on_task_id uuid not null references public.tasks(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (task_id, depends_on_task_id),
  constraint chk_no_self_dependency check (task_id <> depends_on_task_id)
);
create index idx_deps_depends_on on public.task_dependencies(depends_on_task_id);

-- Checklists ----------------------------------------------------------------
create table public.checklist_items (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks(id) on delete cascade,
  label text not null,
  done boolean not null default false,
  position integer not null default 0
);
create index idx_checklist_task on public.checklist_items(task_id, position);

-- Evidencias ----------------------------------------------------------------
create table public.evidence (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks(id) on delete cascade,
  kind text not null check (kind in ('nota','enlace','documento','pr')),
  content text not null default '',
  url text,
  created_at timestamptz not null default now()
);
create index idx_evidence_task on public.evidence(task_id);

-- Actividad -----------------------------------------------------------------
create table public.activity (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  project_id uuid references public.projects(id) on delete cascade,
  task_id uuid references public.tasks(id) on delete set null,
  type text not null,
  summary text not null,
  meta jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index idx_activity_workspace on public.activity(workspace_id, created_at desc);
create index idx_activity_project on public.activity(project_id, created_at desc);

-- Plantillas ----------------------------------------------------------------
create table public.templates (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  name text not null,
  description text not null default '',
  data jsonb not null,
  source_project_id uuid references public.projects(id) on delete set null,
  is_builtin boolean not null default false,
  created_at timestamptz not null default now()
);
create index idx_templates_workspace on public.templates(workspace_id);

-- Integraciones -------------------------------------------------------------
create table public.integrations (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  project_id uuid not null references public.projects(id) on delete cascade,
  provider text not null check (provider in ('github','trello')),
  config jsonb not null default '{}'::jsonb,
  status text not null default 'no_conectado'
    check (status in ('no_conectado','conectado','error')),
  last_error text,
  last_synced_at timestamptz,
  created_at timestamptz not null default now(),
  unique (project_id, provider)
);

-- Elementos externos importados (clave antiduplicados) ----------------------
create table public.external_items (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  provider text not null check (provider in ('github','trello')),
  external_id text not null,
  external_type text not null,
  external_state text,
  external_url text,
  title text not null default '',
  task_id uuid references public.tasks(id) on delete set null,
  raw jsonb not null default '{}'::jsonb,
  synced_at timestamptz not null default now(),
  unique (project_id, provider, external_id)
);
create index idx_external_items_task on public.external_items(task_id);

-- updated_at ---------------------------------------------------------------
create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

create trigger trg_projects_touch before update on public.projects
  for each row execute function public.touch_updated_at();
create trigger trg_tasks_touch before update on public.tasks
  for each row execute function public.touch_updated_at();

-- Dependencias sin ciclos (defensa en el servidor) -------------------------
create or replace function public.check_dependency_cycle()
returns trigger language plpgsql as $$
declare
  cycle_found boolean;
begin
  with recursive reachable as (
    select new.task_id as node
    union all
    select d.task_id
    from public.task_dependencies d
    join reachable r on d.depends_on_task_id = r.node
  )
  select exists (select 1 from reachable where node = new.depends_on_task_id)
  into cycle_found;

  if cycle_found then
    raise exception 'dependencia circular: % -> %', new.task_id, new.depends_on_task_id
      using errcode = '23514';
  end if;
  return new;
end $$;

create trigger trg_deps_no_cycle before insert or update on public.task_dependencies
  for each row execute function public.check_dependency_cycle();

-- ============================== RLS ==============================

create or replace function public.owns_workspace(ws uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.workspaces w
    where w.id = ws and w.owner_id = auth.uid()
  );
$$;

create or replace function public.owns_project(p uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.projects pr
    join public.workspaces w on w.id = pr.workspace_id
    where pr.id = p and w.owner_id = auth.uid()
  );
$$;

create or replace function public.owns_task(t uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.tasks tk
    join public.projects pr on pr.id = tk.project_id
    join public.workspaces w on w.id = pr.workspace_id
    where tk.id = t and w.owner_id = auth.uid()
  );
$$;

alter table public.workspaces        enable row level security;
alter table public.people            enable row level security;
alter table public.projects          enable row level security;
alter table public.phases            enable row level security;
alter table public.tasks             enable row level security;
alter table public.task_dependencies enable row level security;
alter table public.checklist_items   enable row level security;
alter table public.evidence          enable row level security;
alter table public.activity          enable row level security;
alter table public.templates         enable row level security;
alter table public.integrations      enable row level security;
alter table public.external_items    enable row level security;

create policy ws_owner_all on public.workspaces
  for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());

create policy people_ws on public.people
  for all using (public.owns_workspace(workspace_id))
  with check (public.owns_workspace(workspace_id));

create policy projects_ws on public.projects
  for all using (public.owns_workspace(workspace_id))
  with check (public.owns_workspace(workspace_id));

create policy phases_project on public.phases
  for all using (public.owns_project(project_id))
  with check (public.owns_project(project_id));

create policy tasks_project on public.tasks
  for all using (public.owns_project(project_id))
  with check (public.owns_project(project_id));

create policy deps_task on public.task_dependencies
  for all using (public.owns_task(task_id))
  with check (public.owns_task(task_id) and public.owns_task(depends_on_task_id));

create policy checklist_task on public.checklist_items
  for all using (public.owns_task(task_id))
  with check (public.owns_task(task_id));

create policy evidence_task on public.evidence
  for all using (public.owns_task(task_id))
  with check (public.owns_task(task_id));

create policy activity_ws on public.activity
  for all using (public.owns_workspace(workspace_id))
  with check (public.owns_workspace(workspace_id));

create policy templates_ws on public.templates
  for all using (public.owns_workspace(workspace_id))
  with check (public.owns_workspace(workspace_id));

create policy integrations_ws on public.integrations
  for all using (public.owns_workspace(workspace_id))
  with check (public.owns_workspace(workspace_id));

create policy external_items_project on public.external_items
  for all using (public.owns_project(project_id))
  with check (public.owns_project(project_id));

-- ============================== down ==============================
-- drop table if exists public.external_items, public.integrations, public.templates,
--   public.activity, public.evidence, public.checklist_items, public.task_dependencies,
--   public.tasks, public.phases, public.projects, public.people, public.workspaces cascade;
-- drop function if exists public.owns_task(uuid), public.owns_project(uuid),
--   public.owns_workspace(uuid), public.check_dependency_cycle(), public.touch_updated_at();
