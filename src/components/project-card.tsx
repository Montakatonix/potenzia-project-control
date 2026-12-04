// src/components/project-card.tsx
import Link from "next/link";

import type { ProjectSummary } from "@/lib/domain/summary";
import { PROJECT_STATUS_LABEL, PROJECT_STATUS_TONE, relativeDays } from "@/lib/domain/labels";
import { PERSON_KIND_LABEL } from "@/lib/domain/labels";
import { Badge, ProgressBar } from "./ui";

export function ProjectCard({ summary }: { summary: ProjectSummary }) {
  const { project, progress } = summary;

  return (
    <article className="flex flex-col rounded-panel border border-line bg-surface">
      <div className="border-b border-line px-4 py-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <h3 className="text-base font-semibold leading-tight">
            <Link href={`/proyectos/${project.id}`} className="hover:underline">
              {project.name}
            </Link>
          </h3>
          <Badge tone={PROJECT_STATUS_TONE[project.status]}>
            {PROJECT_STATUS_LABEL[project.status]}
          </Badge>
        </div>
        {project.description && (
          <p className="mt-1 line-clamp-2 text-sm text-ink-soft">{project.description}</p>
        )}
        <p className="mt-1.5 text-xs text-ink-soft">
          Fase: {summary.currentPhase?.name ?? "sin fase definida"} · Última actividad{" "}
          {relativeDays(project.last_activity_at)}
        </p>
      </div>

      <div className="space-y-3 px-4 py-3">
        <ProgressBar label="Construcción técnica" result={progress.build} />
        <ProgressBar
          label="Preparación para lanzar"
          result={progress.launch}
          tone="bg-signal-launch"
        />
        <p className="text-xs text-ink-soft">
          {summary.tasksTotal === 0
            ? "Sin tareas todavía"
            : `${summary.tasksDone} de ${summary.tasksTotal} tareas completadas y verificadas`}
        </p>
      </div>

      <div className="space-y-2 border-t border-line px-4 py-3 text-sm">
        {summary.nextTask ? (
          <p>
            <span className="text-ink-soft">Siguiente: </span>
            <Link href={`/tareas/${summary.nextTask.id}`} className="font-medium hover:underline">
              {summary.nextTask.title}
            </Link>
            <span className="text-ink-soft">
              {" — "}
              {summary.nextAssignee
                ? `${summary.nextAssignee.name} (${PERSON_KIND_LABEL[summary.nextAssignee.kind]})`
                : "sin responsable"}
            </span>
          </p>
        ) : (
          <p className="text-ink-soft">
            {summary.tasksTotal === 0
              ? "Añade tareas para saber por dónde seguir."
              : "Nada accionable: todo está terminado, bloqueado o esperando otra tarea."}
          </p>
        )}

        {summary.mainBlocker && (
          <p className="text-signal-block">
            Bloqueo: {summary.mainBlocker.title}
            {summary.mainBlocker.blocked_reason ? ` — ${summary.mainBlocker.blocked_reason}` : ""}
            {summary.blockedCount > 1 ? ` (+${summary.blockedCount - 1} más)` : ""}
          </p>
        )}
      </div>

      {(project.repo_url || project.site_url || project.trello_url) && (
        <div className="flex flex-wrap gap-3 border-t border-line px-4 py-2 text-xs">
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
    </article>
  );
}
