// src/lib/domain/types.ts

export const TASK_STATUSES = [
  "pendiente",
  "en_curso",
  "en_revision",
  "completada",
  "bloqueada",
] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];

export const PROJECT_STATUSES = [
  "planificacion",
  "desarrollo",
  "pruebas",
  "lanzado",
  "pausado",
] as const;
export type ProjectStatus = (typeof PROJECT_STATUSES)[number];

export const PRIORITIES = ["baja", "media", "alta", "critica"] as const;
export type Priority = (typeof PRIORITIES)[number];

export const CATEGORIES = ["construccion", "lanzamiento"] as const;
export type Category = (typeof CATEGORIES)[number];

export const PERSON_KINDS = ["yo", "colaborador", "agente_ia"] as const;
export type PersonKind = (typeof PERSON_KINDS)[number];

export const WEIGHTS = [1, 2, 3, 5, 8] as const;
export type Weight = (typeof WEIGHTS)[number];

export const EVIDENCE_KINDS = ["nota", "enlace", "documento", "pr"] as const;
export type EvidenceKind = (typeof EVIDENCE_KINDS)[number];

export type Person = {
  id: string;
  workspace_id: string;
  name: string;
  kind: PersonKind;
  email: string | null;
  is_self: boolean;
  agent_connection_status: "no_conectado" | "conectado";
};

export type Phase = {
  id: string;
  project_id: string;
  name: string;
  position: number;
};

export type Task = {
  id: string;
  project_id: string;
  /** Heredado del proyecto por la base de datos; sirve para validar responsables. */
  workspace_id: string;
  phase_id: string | null;
  title: string;
  description: string;
  assignee_id: string | null;
  verifier_id: string | null;
  status: TaskStatus;
  priority: Priority;
  due_date: string | null;
  weight: Weight;
  category: Category;
  acceptance_criteria: string;
  blocked_reason: string | null;
  verified_at: string | null;
  verified_by: string | null;
  verification_retired_reason: string | null;
  position: number;
  external_url: string | null;
  created_at: string;
  updated_at: string;
};

export type Project = {
  id: string;
  workspace_id: string;
  name: string;
  description: string;
  status: ProjectStatus;
  current_phase_id: string | null;
  repo_url: string | null;
  site_url: string | null;
  trello_url: string | null;
  archived_at: string | null;
  last_activity_at: string;
  created_at: string;
};

export type Dependency = { task_id: string; depends_on_task_id: string };

export type ChecklistItem = {
  id: string;
  task_id: string;
  label: string;
  done: boolean;
  position: number;
};

export type Evidence = {
  id: string;
  task_id: string;
  kind: EvidenceKind;
  content: string;
  url: string | null;
  created_at: string;
};

export type ActivityEntry = {
  id: string;
  workspace_id: string;
  project_id: string | null;
  task_id: string | null;
  type: string;
  summary: string;
  meta: Record<string, unknown>;
  created_at: string;
};

export type ExternalItem = {
  id: string;
  project_id: string;
  provider: "github" | "trello";
  external_id: string;
  external_type: string;
  external_state: string | null;
  external_url: string | null;
  title: string;
  task_id: string | null;
  synced_at: string;
};

export type Integration = {
  id: string;
  workspace_id: string;
  project_id: string;
  provider: "github" | "trello";
  config: Record<string, unknown>;
  status: "no_conectado" | "conectado" | "error";
  last_error: string | null;
  last_synced_at: string | null;
};

/** Estructura serializada de una plantilla (columna templates.data). */
export type TemplateData = {
  version: 1;
  phases: { key: string; name: string; position: number }[];
  tasks: {
    key: string;
    phaseKey: string | null;
    title: string;
    description: string;
    weight: Weight;
    category: Category;
    priority: Priority;
    acceptance_criteria: string;
    checklist: string[];
    dependsOn: string[];
  }[];
};
