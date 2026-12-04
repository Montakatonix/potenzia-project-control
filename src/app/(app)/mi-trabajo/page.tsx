// src/app/(app)/mi-trabajo/page.tsx
import Link from "next/link";

import { requireSession } from "@/lib/server/workspace";
import { loadWorkspace } from "@/lib/server/queries";
import { buildAgenda, type RankedTask } from "@/lib/domain/next-actions";
import {
  PERSON_KIND_LABEL,
  PRIORITY_LABEL,
  TASK_STATUS_LABEL,
  TASK_STATUS_TONE,
  formatDate,
} from "@/lib/domain/labels";
import { Badge, EmptyState, Panel, inputClass, secondaryButtonClass } from "@/components/ui";
import type { Task } from "@/lib/domain/types";

export const dynamic = "force-dynamic";

type SearchParams = Promise<{ persona?: string }>;

export default async function MiTrabajoPage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const session = await requireSession();
  const { tasks, people, projects, dependencies } = await loadWorkspace(session);

  const personId = params.persona ?? session.selfPersonId;
  const person = people.find((p) => p.id === personId) ?? null;
  const agenda = buildAgenda(personId, tasks, dependencies, new Date());

  const projectName = (id: string) => projects.find((p) => p.id === id)?.name ?? "Proyecto";
  const isMe = personId === session.selfPersonId;

  function TaskLine({ task, extra }: { task: Task; extra?: string }) {
    return (
      <li className="flex flex-wrap items-baseline justify-between gap-2 py-2">
        <div className="min-w-0">
          <Link href={`/tareas/${task.id}`} className="font-medium hover:underline">
            {task.title}
          </Link>
          <p className="text-xs text-ink-soft">
            {projectName(task.project_id)} · Prioridad {PRIORITY_LABEL[task.priority].toLowerCase()}
            {task.due_date ? ` · Vence ${formatDate(task.due_date)}` : ""}
            {extra ? ` · ${extra}` : ""}
          </p>
        </div>
        <Badge tone={TASK_STATUS_TONE[task.status]}>{TASK_STATUS_LABEL[task.status]}</Badge>
      </li>
    );
  }

  function RankedList({ items, empty }: { items: RankedTask[]; empty: string }) {
    if (items.length === 0) return <p className="text-sm text-ink-soft">{empty}</p>;
    return (
      <ul className="divide-y divide-line text-sm">
        {items.map((item) => (
          <TaskLine key={item.task.id} task={item.task} extra={item.reasons.join(" · ")} />
        ))}
      </ul>
    );
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">
            {isMe ? "Lo que me toca" : `Lo que le toca a ${person?.name ?? "esta persona"}`}
          </h1>
          <p className="text-sm text-ink-soft">
            Todas mis tareas accionables de todos los proyectos, ordenadas por vencimiento,
            prioridad y desbloqueos.
          </p>
        </div>
        <form method="get" className="flex items-end gap-2">
          <label className="text-sm">
            <span className="mb-1 block font-medium">Ver la agenda de</span>
            <select className={inputClass} name="persona" defaultValue={personId}>
              {people.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} — {PERSON_KIND_LABEL[p.kind]}
                </option>
              ))}
            </select>
          </label>
          <button type="submit" className={secondaryButtonClass}>
            Ver
          </button>
        </form>
      </header>

      {person?.kind === "agente_ia" && (
        <p className="rounded-panel border border-line bg-surface px-4 py-3 text-sm text-ink-soft">
          {person.name} es un agente registrado como responsable. Estado de conexión:{" "}
          <strong>
            {person.agent_connection_status === "conectado" ? "conectado" : "no conectado"}
          </strong>
          . Sin integración activa, esta lista refleja lo asignado, no trabajo en curso.
        </p>
      )}

      {agenda.next ? (
        <Panel title="Próxima acción recomendada">
          <p className="text-base font-medium">
            <Link href={`/tareas/${agenda.next.task.id}`} className="hover:underline">
              {agenda.next.task.title}
            </Link>
          </p>
          <p className="mt-1 text-sm text-ink-soft">
            {projectName(agenda.next.task.project_id)} · {agenda.nextExplanation}
          </p>
        </Panel>
      ) : (
        <EmptyState
          title="No hay nada accionable ahora mismo"
          hint="Todas las tareas de esta persona están terminadas, bloqueadas o esperando otra tarea."
          actionLabel="Ver el panel"
          actionHref="/panel"
        />
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title={`Vencidas (${agenda.overdue.length})`}>
          <RankedList items={agenda.overdue} empty="Ninguna tarea vencida." />
        </Panel>

        <Panel title={`Para revisar o aprobar (${agenda.toReview.length})`}>
          {agenda.toReview.length === 0 ? (
            <p className="text-sm text-ink-soft">Nada pendiente de tu verificación.</p>
          ) : (
            <ul className="divide-y divide-line text-sm">
              {agenda.toReview.map((task) => (
                <TaskLine key={task.id} task={task} />
              ))}
            </ul>
          )}
        </Panel>

        <Panel
          title={`Desbloquean trabajo de otros (${agenda.unblocking.length})`}
          description="Terminarlas libera tareas de otras personas o agentes"
        >
          <RankedList items={agenda.unblocking} empty="Nada de esta persona bloquea a otros." />
        </Panel>

        <Panel title={`Accionables (${agenda.actionable.length})`}>
          <RankedList items={agenda.actionable} empty="Sin tareas accionables." />
        </Panel>

        <Panel title={`En espera de otras tareas (${agenda.waiting.length})`}>
          {agenda.waiting.length === 0 ? (
            <p className="text-sm text-ink-soft">Nada esperando dependencias.</p>
          ) : (
            <ul className="divide-y divide-line text-sm">
              {agenda.waiting.map((item) => (
                <TaskLine
                  key={item.task.id}
                  task={item.task}
                  extra={`Espera ${item.waitingFor.length} ${item.waitingFor.length === 1 ? "tarea" : "tareas"}`}
                />
              ))}
            </ul>
          )}
        </Panel>

        <Panel title={`Bloqueadas (${agenda.blocked.length})`}>
          {agenda.blocked.length === 0 ? (
            <p className="text-sm text-ink-soft">Sin bloqueos.</p>
          ) : (
            <ul className="divide-y divide-line text-sm">
              {agenda.blocked.map((task) => (
                <TaskLine key={task.id} task={task} extra={task.blocked_reason ?? undefined} />
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </div>
  );
}
