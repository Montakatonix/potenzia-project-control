// src/components/kanban.tsx
import Link from "next/link";

import { TASK_STATUSES, type Dependency, type Person, type Task } from "@/lib/domain/types";
import { TASK_STATUS_LABEL, PRIORITY_LABEL, formatDate } from "@/lib/domain/labels";
import { unmetDependencies } from "@/lib/domain/dependencies";
import { isVerifiedDone } from "@/lib/domain/progress";
import { StatusControl } from "./status-control";

export function Kanban({
  tasks,
  people,
  dependencies,
}: {
  tasks: Task[];
  people: Person[];
  dependencies: Dependency[];
}) {
  const personName = (id: string | null) =>
    id ? (people.find((p) => p.id === id)?.name ?? "Desconocido") : "Sin responsable";

  return (
    <div className="grid gap-3 md:grid-cols-3 xl:grid-cols-5">
      {TASK_STATUSES.map((status) => {
        const column = tasks.filter((t) => t.status === status);
        return (
          <section key={status} className="rounded-panel border border-line bg-paper/60">
            <header className="flex items-baseline justify-between border-b border-line px-3 py-2">
              <h3 className="text-sm font-semibold">{TASK_STATUS_LABEL[status]}</h3>
              <span className="text-xs tabular-nums text-ink-soft">{column.length}</span>
            </header>

            <div className="space-y-2 p-2">
              {column.length === 0 && (
                <p className="px-1 py-3 text-xs text-ink-soft">Sin tareas aquí.</p>
              )}

              {column.map((task) => {
                const waiting = unmetDependencies(task.id, tasks, dependencies);
                return (
                  <article key={task.id} className="rounded border border-line bg-surface p-2.5">
                    <Link href={`/tareas/${task.id}`} className="text-sm font-medium hover:underline">
                      {task.title}
                    </Link>
                    <p className="mt-1 text-xs text-ink-soft">
                      {personName(task.assignee_id)} · Peso {task.weight} ·{" "}
                      {PRIORITY_LABEL[task.priority]}
                    </p>
                    {task.due_date && (
                      <p className="text-xs text-ink-soft">Vence {formatDate(task.due_date)}</p>
                    )}
                    {status === "completada" && (
                      <p
                        className={`mt-1 text-xs ${isVerifiedDone(task) ? "text-signal-build" : "text-signal-launch"}`}
                      >
                        {isVerifiedDone(task)
                          ? "Verificada: cuenta en el progreso"
                          : "Sin verificar: no cuenta en el progreso"}
                      </p>
                    )}
                    {waiting.length > 0 && (
                      <p className="mt-1 text-xs text-signal-launch">
                        No puede empezar: espera {waiting.length}{" "}
                        {waiting.length === 1 ? "tarea" : "tareas"}
                      </p>
                    )}
                    {task.status === "bloqueada" && task.blocked_reason && (
                      <p className="mt-1 text-xs text-signal-block">{task.blocked_reason}</p>
                    )}
                    <StatusControl
                      taskId={task.id}
                      status={task.status}
                      blockedReason={task.blocked_reason}
                    />
                  </article>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
}
