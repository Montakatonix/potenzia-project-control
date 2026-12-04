// src/lib/domain/templates.ts
// Plantillas: exportar la estructura de un proyecto y crear otro a partir de ella.
// Copia estructura (fases, tareas, pesos, checklists, criterios, dependencias internas).
// No copia evidencias, historial, fechas, responsables, credenciales ni enlaces externos.

import type {
  ChecklistItem,
  Dependency,
  Phase,
  Task,
  TemplateData,
  Weight,
} from "./types";

export function projectToTemplateData(
  phases: Phase[],
  tasks: Task[],
  deps: Dependency[],
  checklists: ChecklistItem[],
): TemplateData {
  const phaseKey = new Map<string, string>();
  const orderedPhases = [...phases].sort((a, b) => a.position - b.position);
  orderedPhases.forEach((p, i) => phaseKey.set(p.id, `f${i + 1}`));

  const taskKey = new Map<string, string>();
  const orderedTasks = [...tasks].sort((a, b) => a.position - b.position);
  orderedTasks.forEach((t, i) => taskKey.set(t.id, `t${i + 1}`));

  const checklistByTask = new Map<string, ChecklistItem[]>();
  for (const item of checklists) {
    checklistByTask.set(item.task_id, [...(checklistByTask.get(item.task_id) ?? []), item]);
  }

  return {
    version: 1,
    phases: orderedPhases.map((p, i) => ({
      key: phaseKey.get(p.id)!,
      name: p.name,
      position: i,
    })),
    tasks: orderedTasks.map((t) => ({
      key: taskKey.get(t.id)!,
      phaseKey: t.phase_id ? (phaseKey.get(t.phase_id) ?? null) : null,
      title: t.title,
      description: t.description,
      weight: t.weight,
      category: t.category,
      priority: t.priority,
      acceptance_criteria: t.acceptance_criteria,
      checklist: (checklistByTask.get(t.id) ?? [])
        .sort((a, b) => a.position - b.position)
        .map((c) => c.label),
      dependsOn: deps
        .filter((d) => d.task_id === t.id)
        .map((d) => taskKey.get(d.depends_on_task_id))
        .filter((k): k is string => Boolean(k)),
    })),
  };
}

export type InstantiationPlan = {
  phases: { key: string; name: string; position: number }[];
  tasks: {
    key: string;
    phaseKey: string | null;
    title: string;
    description: string;
    weight: Weight;
    category: TemplateData["tasks"][number]["category"];
    priority: TemplateData["tasks"][number]["priority"];
    acceptance_criteria: string;
    /** Siempre 'pendiente': la plantilla reinicia estados. */
    status: "pendiente";
    /** Siempre null: nunca se copia una verificación. */
    verified_at: null;
    due_date: null;
    assignee_id: string | null;
    checklist: string[];
    position: number;
  }[];
  dependencies: { taskKey: string; dependsOnKey: string }[];
  droppedDependencies: { taskKey: string; dependsOnKey: string }[];
};

/**
 * Convierte una plantilla en un plan de inserción con estados reiniciados.
 * `assignments` reasigna responsables por clave de tarea (opcional).
 */
export function planFromTemplate(
  data: TemplateData,
  assignments: Record<string, string | null> = {},
): InstantiationPlan {
  const validTaskKeys = new Set(data.tasks.map((t) => t.key));
  const validPhaseKeys = new Set(data.phases.map((p) => p.key));

  const dependencies: InstantiationPlan["dependencies"] = [];
  const dropped: InstantiationPlan["droppedDependencies"] = [];

  for (const task of data.tasks) {
    for (const dep of task.dependsOn) {
      if (validTaskKeys.has(dep) && dep !== task.key) {
        dependencies.push({ taskKey: task.key, dependsOnKey: dep });
      } else {
        dropped.push({ taskKey: task.key, dependsOnKey: dep });
      }
    }
  }

  return {
    phases: data.phases.map((p, i) => ({ key: p.key, name: p.name, position: i })),
    tasks: data.tasks.map((t, i) => ({
      key: t.key,
      phaseKey: t.phaseKey && validPhaseKeys.has(t.phaseKey) ? t.phaseKey : null,
      title: t.title,
      description: t.description,
      weight: t.weight,
      category: t.category,
      priority: t.priority,
      acceptance_criteria: t.acceptance_criteria,
      status: "pendiente",
      verified_at: null,
      due_date: null,
      assignee_id: assignments[t.key] ?? null,
      checklist: t.checklist,
      position: i,
    })),
    dependencies,
    droppedDependencies: dropped,
  };
}
