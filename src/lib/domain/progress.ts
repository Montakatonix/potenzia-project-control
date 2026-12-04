// src/lib/domain/progress.ts
// Progreso real: solo cuentan las tareas completadas Y verificadas.

import type { Category, Task } from "./types";

export type ProgressResult = {
  /** null = no hay tareas en el conjunto. La interfaz muestra "Sin tareas". */
  percent: number | null;
  doneWeight: number;
  totalWeight: number;
  doneCount: number;
  totalCount: number;
  /** Peso completado pero pendiente de verificar: no suma al porcentaje. */
  awaitingVerificationWeight: number;
};

const EMPTY: ProgressResult = {
  percent: null,
  doneWeight: 0,
  totalWeight: 0,
  doneCount: 0,
  totalCount: 0,
  awaitingVerificationWeight: 0,
};

/** Una tarea cuenta como progreso solo si está completada y verificada. */
export function isVerifiedDone(task: Pick<Task, "status" | "verified_at">): boolean {
  return task.status === "completada" && task.verified_at !== null;
}

export function computeProgress(tasks: Task[]): ProgressResult {
  if (tasks.length === 0) return { ...EMPTY };

  let doneWeight = 0;
  let totalWeight = 0;
  let doneCount = 0;
  let awaiting = 0;

  for (const task of tasks) {
    totalWeight += task.weight;
    if (isVerifiedDone(task)) {
      doneWeight += task.weight;
      doneCount += 1;
    } else if (task.status === "completada" || task.status === "en_revision") {
      awaiting += task.weight;
    }
  }

  return {
    percent: totalWeight === 0 ? null : Math.round((doneWeight / totalWeight) * 100),
    doneWeight,
    totalWeight,
    doneCount,
    totalCount: tasks.length,
    awaitingVerificationWeight: awaiting,
  };
}

export function computeProgressByCategory(tasks: Task[], category: Category): ProgressResult {
  return computeProgress(tasks.filter((t) => t.category === category));
}

export type ProjectProgress = {
  build: ProgressResult;
  launch: ProgressResult;
  overall: ProgressResult;
};

export function computeProjectProgress(tasks: Task[]): ProjectProgress {
  return {
    build: computeProgressByCategory(tasks, "construccion"),
    launch: computeProgressByCategory(tasks, "lanzamiento"),
    overall: computeProgress(tasks),
  };
}

export function computeProgressByPhase(
  tasks: Task[],
  phaseIds: string[],
): Record<string, ProgressResult> {
  const out: Record<string, ProgressResult> = {};
  for (const phaseId of phaseIds) {
    out[phaseId] = computeProgress(tasks.filter((t) => t.phase_id === phaseId));
  }
  out["__sin_fase__"] = computeProgress(tasks.filter((t) => t.phase_id === null));
  return out;
}

/** Texto para la interfaz: nunca inventa un 0 % cuando no hay tareas. */
export function formatPercent(result: ProgressResult): string {
  return result.percent === null ? "Sin tareas" : `${result.percent} %`;
}

/**
 * Cambio de alcance: diferencia de peso total entre dos conjuntos de tareas.
 * Se registra en la actividad para que el porcentaje no cambie sin explicación.
 */
export function scopeDelta(before: Task[], after: Task[]) {
  const weightOf = (list: Task[]) => list.reduce((sum, t) => sum + t.weight, 0);
  const beforeWeight = weightOf(before);
  const afterWeight = weightOf(after);
  return {
    beforeWeight,
    afterWeight,
    delta: afterWeight - beforeWeight,
    beforePercent: computeProgress(before).percent,
    afterPercent: computeProgress(after).percent,
  };
}
