// src/lib/domain/labels.ts

import type { Category, PersonKind, Priority, ProjectStatus, TaskStatus } from "./types";

export const TASK_STATUS_LABEL: Record<TaskStatus, string> = {
  pendiente: "Pendiente",
  en_curso: "En curso",
  en_revision: "En revisión",
  completada: "Completada",
  bloqueada: "Bloqueada",
};

export const PROJECT_STATUS_LABEL: Record<ProjectStatus, string> = {
  planificacion: "Planificación",
  desarrollo: "En desarrollo",
  pruebas: "En pruebas",
  lanzado: "Lanzado",
  pausado: "Pausado",
};

export const PRIORITY_LABEL: Record<Priority, string> = {
  baja: "Baja",
  media: "Media",
  alta: "Alta",
  critica: "Crítica",
};

export const CATEGORY_LABEL: Record<Category, string> = {
  construccion: "Construcción",
  lanzamiento: "Lanzamiento",
};

export const PERSON_KIND_LABEL: Record<PersonKind, string> = {
  yo: "Yo",
  colaborador: "Colaborador",
  agente_ia: "Agente IA",
};

/** Clases de color por estado. El texto siempre acompaña al color. */
export const TASK_STATUS_TONE: Record<TaskStatus, string> = {
  pendiente: "border-line bg-white text-ink-soft",
  en_curso: "border-signal-build/40 bg-signal-build/10 text-signal-build",
  en_revision: "border-signal-launch/40 bg-signal-launch/10 text-signal-launch",
  completada: "border-signal-build/50 bg-signal-build/15 text-signal-build",
  bloqueada: "border-signal-block/40 bg-signal-block/10 text-signal-block",
};

export const PROJECT_STATUS_TONE: Record<ProjectStatus, string> = {
  planificacion: "border-line bg-paper text-ink-soft",
  desarrollo: "border-signal-build/40 bg-signal-build/10 text-signal-build",
  pruebas: "border-signal-launch/40 bg-signal-launch/10 text-signal-launch",
  lanzado: "border-ink/20 bg-ink text-paper",
  pausado: "border-line bg-paper text-ink-soft",
};

export function formatDate(value: string | null): string {
  if (!value) return "—";
  const date = new Date(value.length === 10 ? `${value}T00:00:00Z` : value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("es-ES", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}

export function relativeDays(value: string | null, today = new Date()): string {
  if (!value) return "—";
  const date = new Date(value.length === 10 ? `${value}T00:00:00Z` : value);
  if (Number.isNaN(date.getTime())) return "—";
  const diff = Math.round((date.getTime() - today.getTime()) / 86_400_000);
  if (diff === 0) return "hoy";
  if (diff === -1) return "ayer";
  if (diff === 1) return "mañana";
  if (diff < 0) return `hace ${Math.abs(diff)} días`;
  return `en ${diff} días`;
}
