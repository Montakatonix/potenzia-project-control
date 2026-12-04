// src/components/task-list.tsx
import Link from "next/link";

import { createTask } from "@/app/actions/tasks";
import { unmetDependencies } from "@/lib/domain/dependencies";
import { isVerifiedDone } from "@/lib/domain/progress";
import {
  CATEGORY_LABEL,
  PRIORITY_LABEL,
  TASK_STATUS_LABEL,
  TASK_STATUS_TONE,
  formatDate,
} from "@/lib/domain/labels";
import { CATEGORIES, TASK_STATUSES } from "@/lib/domain/types";
import type { Dependency, Person, Phase, Project, Task } from "@/lib/domain/types";
import { ActionForm } from "./action-form";
import { TaskFields } from "./task-fields";
import { Badge, Panel, inputClass, secondaryButtonClass } from "./ui";

export type TaskFilters = {
  estado?: string;
  responsable?: string;
  categoria?: string;
  fase?: string;
};

export function TaskList({
  project,
  tasks,
  people,
  phases,
  dependencies,
  filters,
}: {
  project: Project;
  tasks: Task[];
  people: Person[];
  phases: Phase[];
  dependencies: Dependency[];
  filters: TaskFilters;
}) {
  const visible = tasks.filter((task) => {
    if (filters.estado && task.status !== filters.estado) return false;
    if (filters.categoria && task.category !== filters.categoria) return false;
    if (filters.fase && (task.phase_id ?? "") !== filters.fase) return false;
    if (filters.responsable && task.assignee_id !== filters.responsable) return false;
    return true;
  });

  const personName = (id: string | null) =>
    id ? (people.find((p) => p.id === id)?.name ?? "Desconocido") : "Sin responsable";

  return (
    <div className="space-y-4">
      <Panel title="Filtrar tareas">
        <form method="get" className="flex flex-wrap items-end gap-3">
          <input type="hidden" name="vista" value="tareas" />
          <label className="text-sm">
            <span className="mb-1 block font-medium">Estado</span>
            <select className={inputClass} name="estado" defaultValue={filters.estado ?? ""}>
              <option value="">Todos</option>
              {TASK_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {TASK_STATUS_LABEL[status]}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            <span className="mb-1 block font-medium">Responsable</span>
            <select className={inputClass} name="responsable" defaultValue={filters.responsable ?? ""}>
              <option value="">Cualquiera</option>
              {people.map((person) => (
                <option key={person.id} value={person.id}>
                  {person.name}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            <span className="mb-1 block font-medium">Categoría</span>
            <select className={inputClass} name="categoria" defaultValue={filters.categoria ?? ""}>
              <option value="">Ambas</option>
              {CATEGORIES.map((category) => (
                <option key={category} value={category}>
                  {CATEGORY_LABEL[category]}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            <span className="mb-1 block font-medium">Fase</span>
            <select className={inputClass} name="fase" defaultValue={filters.fase ?? ""}>
              <option value="">Todas</option>
              {phases.map((phase) => (
                <option key={phase.id} value={phase.id}>
                  {phase.name}
                </option>
              ))}
            </select>
          </label>
          <button type="submit" className={secondaryButtonClass}>
            Aplicar
          </button>
          <Link href={`/proyectos/${project.id}?vista=tareas`} className="pb-1.5 text-sm underline">
            Limpiar
          </Link>
        </form>
      </Panel>

      <Panel title={`Tareas (${visible.length} de ${tasks.length})`}>
        {visible.length === 0 ? (
          <p className="text-sm text-ink-soft">
            {tasks.length === 0
              ? "Este proyecto no tiene tareas. Crea la primera abajo."
              : "Ninguna tarea coincide con el filtro."}
          </p>
        ) : (
          <ul className="divide-y divide-line">
            {visible.map((task) => {
              const waiting = unmetDependencies(task.id, tasks, dependencies);
              return (
                <li key={task.id} className="flex flex-wrap items-start justify-between gap-2 py-2.5">
                  <div className="min-w-0">
                    <Link href={`/tareas/${task.id}`} className="text-sm font-medium hover:underline">
                      {task.title}
                    </Link>
                    <p className="text-xs text-ink-soft">
                      {personName(task.assignee_id)} · {CATEGORY_LABEL[task.category]} · Peso{" "}
                      {task.weight} · {PRIORITY_LABEL[task.priority]}
                      {task.due_date ? ` · Vence ${formatDate(task.due_date)}` : ""}
                    </p>
                    {waiting.length > 0 && (
                      <p className="text-xs text-signal-launch">
                        No puede empezar: espera {waiting.length}{" "}
                        {waiting.length === 1 ? "tarea" : "tareas"}
                      </p>
                    )}
                    {task.status === "bloqueada" && task.blocked_reason && (
                      <p className="text-xs text-signal-block">{task.blocked_reason}</p>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    {task.status === "completada" && !isVerifiedDone(task) && (
                      <span className="text-xs text-signal-launch">Sin verificar</span>
                    )}
                    <Badge tone={TASK_STATUS_TONE[task.status]}>
                      {TASK_STATUS_LABEL[task.status]}
                    </Badge>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Panel>

      <Panel title="Nueva tarea">
        <ActionForm action={createTask} submitLabel="Crear tarea" pendingLabel="Creando…">
          <TaskFields projectId={project.id} phases={phases} people={people} />
        </ActionForm>
      </Panel>
    </div>
  );
}
