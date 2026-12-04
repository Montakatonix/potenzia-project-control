// src/lib/domain/dependencies.ts
// Dependencias entre tareas: ciclos, tareas que no pueden empezar y desbloqueos.

import { isVerifiedDone } from "./progress";
import type { Dependency, Task } from "./types";

export type DependencyGraph = {
  /** task_id -> ids de las que debe esperar */
  dependsOn: Map<string, string[]>;
  /** task_id -> ids que esperan a esta */
  blocks: Map<string, string[]>;
};

export function buildGraph(deps: Dependency[]): DependencyGraph {
  const dependsOn = new Map<string, string[]>();
  const blocks = new Map<string, string[]>();
  for (const d of deps) {
    dependsOn.set(d.task_id, [...(dependsOn.get(d.task_id) ?? []), d.depends_on_task_id]);
    blocks.set(d.depends_on_task_id, [...(blocks.get(d.depends_on_task_id) ?? []), d.task_id]);
  }
  return { dependsOn, blocks };
}

/**
 * ¿Añadir `taskId -> dependsOnId` crearía un ciclo?
 * Cierto también si son la misma tarea.
 */
export function wouldCreateCycle(
  deps: Dependency[],
  taskId: string,
  dependsOnId: string,
): boolean {
  if (taskId === dependsOnId) return true;
  const { dependsOn } = buildGraph(deps);
  const stack = [dependsOnId];
  const seen = new Set<string>();
  while (stack.length > 0) {
    const current = stack.pop()!;
    if (current === taskId) return true;
    if (seen.has(current)) continue;
    seen.add(current);
    stack.push(...(dependsOn.get(current) ?? []));
  }
  return false;
}

/** Ids de las dependencias sin terminar (no completadas y verificadas). */
export function unmetDependencies(
  taskId: string,
  tasks: Task[],
  deps: Dependency[],
): string[] {
  const byId = new Map(tasks.map((t) => [t.id, t]));
  const { dependsOn } = buildGraph(deps);
  return (dependsOn.get(taskId) ?? []).filter((id) => {
    const dep = byId.get(id);
    if (!dep) return false;
    return !isVerifiedDone(dep);
  });
}

/** Una tarea es accionable si no está terminada, no está bloqueada y sus dependencias están hechas. */
export function isActionable(task: Task, tasks: Task[], deps: Dependency[]): boolean {
  if (task.status === "completada" || task.status === "bloqueada") return false;
  return unmetDependencies(task.id, tasks, deps).length === 0;
}

/** Tareas que no pueden empezar todavía porque dependen de otras. */
export function waitingTasks(tasks: Task[], deps: Dependency[]): Task[] {
  return tasks.filter(
    (t) =>
      t.status !== "completada" &&
      t.status !== "bloqueada" &&
      unmetDependencies(t.id, tasks, deps).length > 0,
  );
}

/**
 * Cuántas tareas de otros responsables se desbloquean al terminar `taskId`.
 * Solo cuenta las que quedarían accionables inmediatamente.
 */
export function unlocksCount(taskId: string, tasks: Task[], deps: Dependency[]): number {
  const byId = new Map(tasks.map((t) => [t.id, t]));
  const { blocks } = buildGraph(deps);
  const dependents = blocks.get(taskId) ?? [];
  let count = 0;
  for (const id of dependents) {
    const dependent = byId.get(id);
    if (!dependent || dependent.status === "completada") continue;
    const remaining = unmetDependencies(id, tasks, deps).filter((x) => x !== taskId);
    if (remaining.length === 0) count += 1;
  }
  return count;
}

/** Orden topológico estable; devuelve null si el grafo tiene un ciclo. */
export function topologicalOrder(tasks: Task[], deps: Dependency[]): string[] | null {
  const ids = tasks.map((t) => t.id);
  const { dependsOn } = buildGraph(deps);
  const indegree = new Map<string, number>(ids.map((id) => [id, 0]));
  for (const id of ids) {
    const parents = (dependsOn.get(id) ?? []).filter((p) => indegree.has(p));
    indegree.set(id, parents.length);
  }
  const queue = ids.filter((id) => indegree.get(id) === 0);
  const order: string[] = [];
  while (queue.length > 0) {
    const id = queue.shift()!;
    order.push(id);
    for (const child of ids) {
      if ((dependsOn.get(child) ?? []).includes(id)) {
        const next = (indegree.get(child) ?? 0) - 1;
        indegree.set(child, next);
        if (next === 0) queue.push(child);
      }
    }
  }
  return order.length === ids.length ? order : null;
}
