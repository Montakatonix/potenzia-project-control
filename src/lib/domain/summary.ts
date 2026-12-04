// src/lib/domain/summary.ts
// Resumen de un proyecto para la tarjeta del panel.

import { isActionable } from "./dependencies";
import { computeProjectProgress, type ProjectProgress } from "./progress";
import { rankTask } from "./next-actions";
import type { Dependency, Person, Phase, Project, Task } from "./types";

export type ProjectSummary = {
  project: Project;
  progress: ProjectProgress;
  currentPhase: Phase | null;
  tasksDone: number;
  tasksTotal: number;
  nextTask: Task | null;
  nextAssignee: Person | null;
  nextReason: string | null;
  mainBlocker: Task | null;
  blockedCount: number;
  reviewCount: number;
  pendingCount: number;
};

export function summarizeProject(
  project: Project,
  tasks: Task[],
  deps: Dependency[],
  people: Person[],
  phases: Phase[],
  today: Date = new Date(),
): ProjectSummary {
  const projectTasks = tasks.filter((t) => t.project_id === project.id);
  const progress = computeProjectProgress(projectTasks);

  const ranked = projectTasks
    .filter((t) => isActionable(t, projectTasks, deps))
    .map((t) => rankTask(t, projectTasks, deps, today))
    .sort((a, b) => b.score - a.score);

  const next = ranked[0] ?? null;
  const blocked = projectTasks.filter((t) => t.status === "bloqueada");

  const byPriority = { critica: 0, alta: 1, media: 2, baja: 3 } as const;
  const mainBlocker =
    [...blocked].sort((a, b) => byPriority[a.priority] - byPriority[b.priority])[0] ?? null;

  return {
    project,
    progress,
    currentPhase: phases.find((p) => p.id === project.current_phase_id) ?? null,
    tasksDone: projectTasks.filter((t) => t.status === "completada" && t.verified_at !== null).length,
    tasksTotal: projectTasks.length,
    nextTask: next?.task ?? null,
    nextAssignee: next ? (people.find((p) => p.id === next.task.assignee_id) ?? null) : null,
    nextReason: next && next.reasons.length > 0 ? next.reasons.join(" · ") : null,
    mainBlocker,
    blockedCount: blocked.length,
    reviewCount: projectTasks.filter((t) => t.status === "en_revision").length,
    pendingCount: projectTasks.filter(
      (t) => t.status === "pendiente" || t.status === "en_curso",
    ).length,
  };
}
