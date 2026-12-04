// src/lib/domain/next-actions.ts
// Vista "Lo que me toca". Reglas explícitas y auditables, sin modelo de IA.

import { isActionable, unlocksCount, unmetDependencies } from "./dependencies";
import type { Dependency, Priority, Task } from "./types";

const PRIORITY_SCORE: Record<Priority, number> = {
  critica: 40,
  alta: 25,
  media: 12,
  baja: 4,
};

export type RankedTask = {
  task: Task;
  score: number;
  reasons: string[];
  overdueDays: number;
  unlocks: number;
};

export type PersonAgenda = {
  actionable: RankedTask[];
  overdue: RankedTask[];
  toReview: Task[];
  unblocking: RankedTask[];
  waiting: { task: Task; waitingFor: string[] }[];
  blocked: Task[];
  next: RankedTask | null;
  nextExplanation: string | null;
};

export function daysOverdue(dueDate: string | null, today: Date): number {
  if (!dueDate) return 0;
  const due = new Date(`${dueDate}T00:00:00Z`);
  const ref = new Date(
    Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()),
  );
  const diff = Math.floor((ref.getTime() - due.getTime()) / 86_400_000);
  return diff > 0 ? diff : 0;
}

function daysUntil(dueDate: string | null, today: Date): number | null {
  if (!dueDate) return null;
  const due = new Date(`${dueDate}T00:00:00Z`);
  const ref = new Date(
    Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()),
  );
  return Math.floor((due.getTime() - ref.getTime()) / 86_400_000);
}

/**
 * Puntuación = vencimiento + prioridad + desbloqueo + trabajo ya empezado.
 * Cada sumando deja su motivo en `reasons` para poder explicar el orden.
 */
export function rankTask(
  task: Task,
  allTasks: Task[],
  deps: Dependency[],
  today: Date,
): RankedTask {
  const reasons: string[] = [];
  let score = 0;

  const overdue = daysOverdue(task.due_date, today);
  if (overdue > 0) {
    const points = 50 + Math.min(overdue, 30);
    score += points;
    reasons.push(`Vencida hace ${overdue} ${overdue === 1 ? "día" : "días"}`);
  } else {
    const until = daysUntil(task.due_date, today);
    if (until !== null && until <= 7) {
      score += 20 - until * 2;
      reasons.push(until === 0 ? "Vence hoy" : `Vence en ${until} días`);
    }
  }

  score += PRIORITY_SCORE[task.priority];
  if (task.priority === "critica" || task.priority === "alta") {
    reasons.push(`Prioridad ${task.priority === "critica" ? "crítica" : "alta"}`);
  }

  const unlocks = unlocksCount(task.id, allTasks, deps);
  if (unlocks > 0) {
    score += unlocks * 15;
    reasons.push(
      `Desbloquea ${unlocks} ${unlocks === 1 ? "tarea" : "tareas"} de otros`,
    );
  }

  if (task.status === "en_curso") {
    score += 8;
    reasons.push("Ya está empezada");
  }

  return { task, score, reasons, overdueDays: overdue, unlocks };
}

function byScore(a: RankedTask, b: RankedTask): number {
  if (b.score !== a.score) return b.score - a.score;
  const aDue = a.task.due_date ?? "9999-12-31";
  const bDue = b.task.due_date ?? "9999-12-31";
  if (aDue !== bDue) return aDue < bDue ? -1 : 1;
  return a.task.title.localeCompare(b.task.title, "es");
}

export function buildAgenda(
  personId: string,
  tasks: Task[],
  deps: Dependency[],
  today: Date = new Date(),
): PersonAgenda {
  const mine = tasks.filter((t) => t.assignee_id === personId);

  const actionable = mine
    .filter((t) => isActionable(t, tasks, deps))
    .map((t) => rankTask(t, tasks, deps, today))
    .sort(byScore);

  const overdue = actionable.filter((r) => r.overdueDays > 0);
  const unblocking = actionable.filter((r) => r.unlocks > 0);

  const toReview = tasks.filter(
    (t) => t.verifier_id === personId && (t.status === "en_revision" || (t.status === "completada" && t.verified_at === null)),
  );

  const waiting = mine
    .filter((t) => t.status !== "completada" && t.status !== "bloqueada")
    .map((t) => ({ task: t, waitingFor: unmetDependencies(t.id, tasks, deps) }))
    .filter((w) => w.waitingFor.length > 0);

  const blocked = mine.filter((t) => t.status === "bloqueada");

  const next = actionable[0] ?? null;
  const nextExplanation = next
    ? next.reasons.length > 0
      ? next.reasons.join(" · ")
      : "Es la tarea accionable de mayor prioridad"
    : null;

  return { actionable, overdue, toReview, unblocking, waiting, blocked, next, nextExplanation };
}
