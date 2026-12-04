// src/app/(app)/panel/page.tsx
import Link from "next/link";

import { requireSession } from "@/lib/server/workspace";
import { loadWorkspace } from "@/lib/server/queries";
import { summarizeProject } from "@/lib/domain/summary";
import { isActionable } from "@/lib/domain/dependencies";
import { PROJECT_STATUSES } from "@/lib/domain/types";
import { PROJECT_STATUS_LABEL, formatDate } from "@/lib/domain/labels";
import { ProjectCard } from "@/components/project-card";
import { EmptyState, Metric, Panel, inputClass, secondaryButtonClass } from "@/components/ui";

export const dynamic = "force-dynamic";

type SearchParams = Promise<{
  q?: string;
  estado?: string;
  responsable?: string;
  bloqueos?: string;
}>;

export default async function PanelPage({ searchParams }: { searchParams: SearchParams }) {
  const filters = await searchParams;
  const session = await requireSession();
  const { projects, tasks, people, phases, dependencies, activity } = await loadWorkspace(session);

  const summaries = projects.map((project) =>
    summarizeProject(project, tasks, dependencies, people, phases),
  );

  const query = (filters.q ?? "").trim().toLowerCase();
  const visible = summaries.filter((summary) => {
    if (query && !`${summary.project.name} ${summary.project.description}`.toLowerCase().includes(query)) {
      return false;
    }
    if (filters.estado && summary.project.status !== filters.estado) return false;
    if (filters.bloqueos === "1" && summary.blockedCount === 0) return false;
    if (filters.responsable) {
      const has = tasks.some(
        (t) => t.project_id === summary.project.id && t.assignee_id === filters.responsable,
      );
      if (!has) return false;
    }
    return true;
  });

  const openTasks = tasks.filter((t) => t.status !== "completada");
  const myTasks = tasks.filter(
    (t) => t.assignee_id === session.selfPersonId && t.status !== "completada",
  );
  const myActionable = myTasks.filter((t) => isActionable(t, tasks, dependencies));

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Panel</h1>
          <p className="text-sm text-ink-soft">
            {projects.length} {projects.length === 1 ? "proyecto activo" : "proyectos activos"} en{" "}
            {session.workspaceName}
          </p>
        </div>
        <Link href="/proyectos/nuevo" className={secondaryButtonClass}>
          Nuevo proyecto
        </Link>
      </header>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Metric
          label="Pendientes y en curso"
          value={String(
            openTasks.filter((t) => t.status === "pendiente" || t.status === "en_curso").length,
          )}
        />
        <Metric
          label="En revisión"
          value={String(tasks.filter((t) => t.status === "en_revision").length)}
          hint="No cuentan como progreso"
        />
        <Metric
          label="Bloqueadas"
          value={String(tasks.filter((t) => t.status === "bloqueada").length)}
        />
        <Metric
          label="Mías accionables"
          value={String(myActionable.length)}
          hint={`${myTasks.length} asignadas a mí sin terminar`}
        />
      </div>

      <Panel title="Buscar y filtrar">
        <form method="get" className="flex flex-wrap items-end gap-3">
          <label className="text-sm">
            <span className="mb-1 block font-medium">Buscar</span>
            <input
              className={inputClass}
              type="search"
              name="q"
              defaultValue={filters.q ?? ""}
              placeholder="Nombre o descripción"
            />
          </label>
          <label className="text-sm">
            <span className="mb-1 block font-medium">Estado</span>
            <select className={inputClass} name="estado" defaultValue={filters.estado ?? ""}>
              <option value="">Todos</option>
              {PROJECT_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {PROJECT_STATUS_LABEL[status]}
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
          <label className="flex items-center gap-2 pb-1.5 text-sm">
            <input type="checkbox" name="bloqueos" value="1" defaultChecked={filters.bloqueos === "1"} />
            Solo con bloqueos
          </label>
          <button type="submit" className={secondaryButtonClass}>
            Aplicar
          </button>
          <Link href="/panel" className="pb-1.5 text-sm underline">
            Limpiar
          </Link>
        </form>
      </Panel>

      {projects.length === 0 ? (
        <EmptyState
          title="Todavía no hay proyectos"
          hint="Crea el primero desde cero o arranca con una plantilla de ecommerce, SaaS o web de servicios."
          actionLabel="Crear proyecto"
          actionHref="/proyectos/nuevo"
        />
      ) : visible.length === 0 ? (
        <EmptyState
          title="Ningún proyecto coincide con el filtro"
          hint="Prueba a quitar el estado o el responsable seleccionado."
          actionLabel="Ver todos"
          actionHref="/panel"
        />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2 2xl:grid-cols-3">
          {visible.map((summary) => (
            <ProjectCard key={summary.project.id} summary={summary} />
          ))}
        </div>
      )}

      <Panel title="Actividad reciente" description="Últimos movimientos en todos los proyectos">
        {activity.length === 0 ? (
          <p className="text-sm text-ink-soft">
            Nada registrado todavía. La actividad aparece al crear proyectos, cambiar estados,
            verificar tareas o importar de GitHub y Trello.
          </p>
        ) : (
          <ul className="divide-y divide-line text-sm">
            {activity.slice(0, 12).map((entry) => (
              <li key={entry.id} className="flex flex-wrap justify-between gap-2 py-2">
                <span>{entry.summary}</span>
                <span className="text-xs text-ink-soft">{formatDate(entry.created_at)}</span>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
