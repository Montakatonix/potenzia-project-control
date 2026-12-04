// src/app/(app)/proyectos/[id]/page.tsx
import Link from "next/link";
import { notFound } from "next/navigation";

import { requireSession } from "@/lib/server/workspace";
import { loadProject } from "@/lib/server/queries";
import { summarizeProject } from "@/lib/domain/summary";
import { buildAgenda } from "@/lib/domain/next-actions";
import { computeProgress } from "@/lib/domain/progress";
import {
  PERSON_KIND_LABEL,
  PROJECT_STATUS_LABEL,
  PROJECT_STATUS_TONE,
  formatDate,
} from "@/lib/domain/labels";
import { Badge, EmptyState, Panel, ProgressBar } from "@/components/ui";
import { Kanban } from "@/components/kanban";
import { TaskList, type TaskFilters } from "@/components/task-list";
import { ProjectPhases } from "@/components/project-phases";
import { ProjectSettings } from "@/components/project-settings";
import { IntegrationsPanel } from "@/components/integrations-panel";

export const dynamic = "force-dynamic";

const VIEWS = [
  { key: "resumen", label: "Resumen" },
  { key: "fases", label: "Fases" },
  { key: "kanban", label: "Kanban" },
  { key: "tareas", label: "Tareas" },
  { key: "responsables", label: "Responsables" },
  { key: "actividad", label: "Actividad" },
  { key: "integraciones", label: "Integraciones" },
  { key: "ajustes", label: "Configuración" },
] as const;

type Params = Promise<{ id: string }>;
type SearchParams = Promise<{ vista?: string } & TaskFilters>;

export default async function ProyectoPage({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: SearchParams;
}) {
  const { id } = await params;
  const query = await searchParams;
  const view = VIEWS.find((v) => v.key === query.vista)?.key ?? "resumen";

  const session = await requireSession();
  const detail = await loadProject(session, id);
  if (!detail) notFound();

  const { project, phases, tasks, people, dependencies, activity, integrations, externalItems } =
    detail;
  const summary = summarizeProject(project, tasks, dependencies, people, phases);

  return (
    <div className="space-y-5">
      <header className="space-y-2">
        <Link href="/panel" className="text-sm underline">
          Volver al panel
        </Link>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-xl font-semibold tracking-tight">{project.name}</h1>
            <p className="text-sm text-ink-soft">
              Fase: {summary.currentPhase?.name ?? "sin fase definida"} · Última actividad{" "}
              {formatDate(project.last_activity_at)}
            </p>
          </div>
          <Badge tone={PROJECT_STATUS_TONE[project.status]}>
            {PROJECT_STATUS_LABEL[project.status]}
          </Badge>
        </div>
        {project.archived_at && (
          <p className="rounded border border-line bg-surface px-3 py-2 text-sm text-ink-soft">
            Proyecto archivado el {formatDate(project.archived_at)}. No aparece en el panel.
          </p>
        )}
      </header>

      <nav className="flex gap-1 overflow-x-auto border-b border-line pb-2">
        {VIEWS.map((item) => (
          <Link
            key={item.key}
            href={`/proyectos/${project.id}?vista=${item.key}`}
            aria-current={view === item.key ? "page" : undefined}
            className={`shrink-0 rounded px-2.5 py-1.5 text-sm font-medium ${
              view === item.key ? "bg-ink text-paper" : "text-ink hover:bg-surface"
            }`}
          >
            {item.label}
          </Link>
        ))}
      </nav>

      {view === "resumen" && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Panel title="Progreso verificado">
            <div className="space-y-4">
              <ProgressBar label="Construcción técnica" result={summary.progress.build} />
              <ProgressBar
                label="Preparación para lanzar"
                result={summary.progress.launch}
                tone="bg-signal-launch"
              />
              <ProgressBar label="Conjunto del proyecto" result={summary.progress.overall} />
              <p className="text-sm text-ink-soft">
                {summary.tasksTotal === 0
                  ? "Sin tareas: no hay porcentaje que mostrar."
                  : `${summary.tasksDone} de ${summary.tasksTotal} tareas completadas y verificadas. Solo cuentan las verificadas.`}
              </p>
            </div>
          </Panel>

          <Panel title="Situación">
            <ul className="space-y-2 text-sm">
              <li>
                <span className="text-ink-soft">Siguiente acción: </span>
                {summary.nextTask ? (
                  <>
                    <Link href={`/tareas/${summary.nextTask.id}`} className="font-medium hover:underline">
                      {summary.nextTask.title}
                    </Link>
                    <span className="text-ink-soft">
                      {" — "}
                      {summary.nextAssignee?.name ?? "sin responsable"}
                    </span>
                    {summary.nextReason && (
                      <p className="text-xs text-ink-soft">{summary.nextReason}</p>
                    )}
                  </>
                ) : (
                  <span className="text-ink-soft">nada accionable ahora mismo.</span>
                )}
              </li>
              <li>
                <span className="text-ink-soft">Pendientes o en curso: </span>
                {summary.pendingCount}
              </li>
              <li>
                <span className="text-ink-soft">En revisión: </span>
                {summary.reviewCount}
              </li>
              <li className={summary.blockedCount > 0 ? "text-signal-block" : undefined}>
                <span className="text-ink-soft">Bloqueadas: </span>
                {summary.blockedCount}
                {summary.mainBlocker && ` — ${summary.mainBlocker.title}`}
              </li>
            </ul>

            {(project.repo_url || project.site_url || project.trello_url) && (
              <div className="mt-4 flex flex-wrap gap-3 border-t border-line pt-3 text-sm">
                {project.repo_url && (
                  <a href={project.repo_url} className="underline" target="_blank" rel="noreferrer">
                    Repositorio
                  </a>
                )}
                {project.site_url && (
                  <a href={project.site_url} className="underline" target="_blank" rel="noreferrer">
                    Web
                  </a>
                )}
                {project.trello_url && (
                  <a href={project.trello_url} className="underline" target="_blank" rel="noreferrer">
                    Trello
                  </a>
                )}
              </div>
            )}
          </Panel>

          {project.description && (
            <div className="lg:col-span-2">
              <Panel title="Descripción">
                <p className="text-sm whitespace-pre-line">{project.description}</p>
              </Panel>
            </div>
          )}
        </div>
      )}

      {view === "fases" && <ProjectPhases project={project} phases={phases} tasks={tasks} />}

      {view === "kanban" &&
        (tasks.length === 0 ? (
          <EmptyState
            title="El tablero está vacío"
            hint="Crea tareas para verlas repartidas por estado."
            actionLabel="Crear tarea"
            actionHref={`/proyectos/${project.id}?vista=tareas`}
          />
        ) : (
          <Kanban tasks={tasks} people={people} dependencies={dependencies} />
        ))}

      {view === "tareas" && (
        <TaskList
          project={project}
          tasks={tasks}
          people={people}
          phases={phases}
          dependencies={dependencies}
          filters={query}
        />
      )}

      {view === "responsables" && (
        <div className="grid gap-4 lg:grid-cols-2">
          {people.map((person) => {
            const own = tasks.filter((t) => t.assignee_id === person.id);
            const agenda = buildAgenda(person.id, tasks, dependencies, new Date());
            return (
              <Panel
                key={person.id}
                title={`${person.name} — ${PERSON_KIND_LABEL[person.kind]}`}
                action={
                  <Link href={`/mi-trabajo?persona=${person.id}`} className="text-sm underline">
                    Ver su agenda
                  </Link>
                }
              >
                {person.kind === "agente_ia" && (
                  <p className="mb-2 text-xs text-ink-soft">
                    Responsable registrado. Conexión:{" "}
                    {person.agent_connection_status === "conectado" ? "conectada" : "no conectada"}.
                  </p>
                )}
                <ProgressBar label="Progreso verificado de sus tareas" result={computeProgress(own)} />
                <ul className="mt-3 space-y-1 text-sm text-ink-soft">
                  <li>{own.length} tareas asignadas en este proyecto</li>
                  <li>{agenda.actionable.filter((r) => r.task.project_id === project.id).length} accionables</li>
                  <li>{own.filter((t) => t.status === "bloqueada").length} bloqueadas</li>
                </ul>
              </Panel>
            );
          })}
          {people.length === 0 && (
            <EmptyState
              title="Sin responsables"
              hint="Añade colaboradores o agentes para poder asignar tareas."
              actionLabel="Gestionar responsables"
              actionHref="/responsables"
            />
          )}
        </div>
      )}

      {view === "actividad" && (
        <Panel title="Historial" description="Cambios de estado, verificaciones, alcance e importaciones">
          {activity.length === 0 ? (
            <p className="text-sm text-ink-soft">Sin movimientos registrados.</p>
          ) : (
            <ul className="divide-y divide-line text-sm">
              {activity.map((entry) => (
                <li key={entry.id} className="flex flex-wrap justify-between gap-2 py-2">
                  <span>{entry.summary}</span>
                  <span className="text-xs text-ink-soft">{formatDate(entry.created_at)}</span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      )}

      {view === "integraciones" && (
        <IntegrationsPanel
          projectId={project.id}
          integrations={integrations}
          externalItems={externalItems}
        />
      )}

      {view === "ajustes" && <ProjectSettings project={project} />}
    </div>
  );
}
