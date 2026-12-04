// src/lib/schemas/index.ts
import { z } from "zod";

import {
  CATEGORIES,
  EVIDENCE_KINDS,
  PERSON_KINDS,
  PRIORITIES,
  PROJECT_STATUSES,
  TASK_STATUSES,
  WEIGHTS,
} from "@/lib/domain/types";

const optionalUrl = z
  .string()
  .trim()
  .max(500)
  .refine((v) => v === "" || /^https?:\/\//.test(v), "Debe empezar por http:// o https://")
  .transform((v) => (v === "" ? null : v));

const optionalId = z
  .string()
  .trim()
  .transform((v) => (v === "" ? null : v))
  .pipe(z.string().uuid().nullable());

export const credentialsSchema = z.object({
  email: z.string().trim().email("Correo no válido"),
  password: z.string().min(8, "Mínimo 8 caracteres"),
});

export const projectSchema = z.object({
  name: z.string().trim().min(1, "El nombre es obligatorio").max(120),
  description: z.string().trim().max(2000).default(""),
  status: z.enum(PROJECT_STATUSES).default("planificacion"),
  repo_url: optionalUrl.optional(),
  site_url: optionalUrl.optional(),
  trello_url: optionalUrl.optional(),
  current_phase_id: optionalId.optional(),
});

export const phaseSchema = z.object({
  project_id: z.string().uuid(),
  name: z.string().trim().min(1, "El nombre es obligatorio").max(80),
});

export const personSchema = z.object({
  name: z.string().trim().min(1, "El nombre es obligatorio").max(80),
  kind: z.enum(PERSON_KINDS),
  email: z
    .string()
    .trim()
    .max(200)
    .transform((v) => (v === "" ? null : v))
    .pipe(z.string().email("Correo no válido").nullable()),
});

export const taskSchema = z.object({
  project_id: z.string().uuid(),
  phase_id: optionalId.optional(),
  title: z.string().trim().min(1, "El título es obligatorio").max(200),
  description: z.string().trim().max(4000).default(""),
  assignee_id: optionalId.optional(),
  verifier_id: optionalId.optional(),
  status: z.enum(TASK_STATUSES).default("pendiente"),
  priority: z.enum(PRIORITIES).default("media"),
  due_date: z
    .string()
    .trim()
    .transform((v) => (v === "" ? null : v))
    .pipe(z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha no válida").nullable()),
  weight: z.coerce.number().refine((n) => (WEIGHTS as readonly number[]).includes(n), {
    message: "El peso debe ser 1, 2, 3, 5 u 8",
  }),
  category: z.enum(CATEGORIES).default("construccion"),
  acceptance_criteria: z.string().trim().max(2000).default(""),
  blocked_reason: z
    .string()
    .trim()
    .max(500)
    .transform((v) => (v === "" ? null : v)),
  external_url: optionalUrl.optional(),
});

export const statusChangeSchema = z.object({
  task_id: z.string().uuid(),
  status: z.enum(TASK_STATUSES),
  blocked_reason: z.string().trim().max(500).optional().default(""),
});

export const evidenceSchema = z.object({
  task_id: z.string().uuid(),
  kind: z.enum(EVIDENCE_KINDS),
  content: z.string().trim().max(2000).default(""),
  url: optionalUrl.optional(),
});

export const checklistSchema = z.object({
  task_id: z.string().uuid(),
  label: z.string().trim().min(1).max(200),
});

export const dependencySchema = z.object({
  task_id: z.string().uuid(),
  depends_on_task_id: z.string().uuid(),
});

export const templateFromProjectSchema = z.object({
  project_id: z.string().uuid(),
  name: z.string().trim().min(1, "El nombre es obligatorio").max(120),
  description: z.string().trim().max(500).default(""),
});

export const projectFromTemplateSchema = z.object({
  template_id: z.string().uuid(),
  name: z.string().trim().min(1, "El nombre es obligatorio").max(120),
  assignee_id: optionalId.optional(),
});

export const githubImportSchema = z.object({
  project_id: z.string().uuid(),
  repo: z
    .string()
    .trim()
    .regex(/^[\w.-]+\/[\w.-]+$/, "Formato esperado: usuario/repositorio"),
  create_tasks: z.coerce.boolean().default(false),
});

export const trelloImportSchema = z.object({
  project_id: z.string().uuid(),
  board_id: z.string().trim().min(1, "Identificador de tablero obligatorio").max(100),
  create_tasks: z.coerce.boolean().default(false),
});

export type ActionState = { ok: boolean; error?: string; message?: string };
