// src/app/(app)/tareas/[id]/page.tsx
import Link from "next/link";
import { notFound } from "next/navigation";

import { requireSession } from "@/lib/server/workspace";
import { loadTask } from "@/lib/server/queries";
import {
  addChecklistItem,
  addDependency,
  addEvidence,
  deleteTask,
  removeDependency,
  toggleChecklistItem,
  updateTask,
  verifyTask,
} from "@/app/actions/tasks";
import { unlocksCount, unmetDependencies } from "@/lib/domain/dependencies";
import { isVerifiedDone } from "@/lib/domain/progress";
import { EVIDENCE_KINDS } from "@/lib/domain/types";
import {
  CATEGORY_LABEL,
  PRIORITY_LABEL,
  TASK_STATUS_LABEL,
  TASK_STATUS_TONE,
  formatDate,
} from "@/lib/domain/labels";
import { ActionForm } from "@/components/action-form";
import { TaskFields } from "@/components/task-fields";
import { Badge, Field, Panel, inputClass } from "@/components/ui";

export const dynamic = "force-dynamic";

type Params = Promise<{ id: string }>;

export default async function TareaPage({ params }: { params: Params }) {
  const { id } = await params;
  const session = await requireSession();
  const detail = await loadTask(session, id);
  if (!detail) notFound();

  const { task, project, phases, people, checklist, evidence, dependencies, projectTasks } = detail;

  const personName = (personId: string | null) =>
    personId ? (people.find((p) => p.id === personId)?.name ?? "Desconocido") : "Sin asignar";

  const waiting = unmetDependencies(task.id, projectTasks, dependencies);
  const unlocks = unlocksCount(task.id, projectTasks, dependencies);
  const myDeps = dependencies.filter((d) => d.task_id === task.id);
  const verified = isVerifiedDone(task);
  const checklistDone = checklist.filter((c) => c.done).length;

  return (
    <div className="space-y-5">
      <header className="space-y-2">
        <Link href={`/proyectos/${project.id}?vista=tareas`} className="text-sm underline">
          Volver a {project.name}
        </Link>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-xl font-semibold tracking-tight">{task.title}</h1>
            <p className="text-sm text-ink-soft">
              {CATEGORY_LABEL[task.category]} · Peso {task.weight} ·{" "}
              {PRIORITY_LABEL[task.priority]}
              {task.due_date ? ` · Vence ${formatDate(task.due_date)}` : ""}
            </p>
          </div>
          <Badge tone={TASK_STATUS_TONE[task.status]}>{TASK_STATUS_LABEL[task.status]}</Badge>
        </div>
      </header>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Verificación">
          <p className="text-sm">
            {verified ? (
              <span className="text-signal-build">
                Verificada el {formatDate(task.verified_at)} por {personName(task.verified_by)}. Cuenta
                en el progreso.
              </span>
            ) : task.status === "completada" ? (
              <span className="text-signal-launch">
                Completada pero sin verificar: todavía no cuenta en el progreso.
              </span>
            ) : (
              <span className="text-ink-soft">
                Solo se verifican tareas completadas. Ni el checklist ni un commit la dan por buena.
              </span>
            )}
          </p>

          {task.verification_retired_reason && task.verified_at === null && (
            <p className="mt-2 rounded border border-signal-launch/40 bg-signal-launch/10 px-2.5 py-1.5 text-sm text-signal-launch">
              Se retiró la verificación anterior porque {task.verification_retired_reason}. Hay que
              volver a comprobar los criterios.
            </p>
          )}

          <div className="mt-3">
            <ActionForm
              action={verifyTask}
              submitLabel={verified ? "Retirar verificación" : "Verificar tarea"}
              variant={verified ? "secondary" : "primary"}
            >
              <input type="hidden" name="task_id" value={task.id} />
              {verified && <input type="hidden" name="undo" value="1" />}
            </ActionForm>
          </div>

          <dl className="mt-4 space-y-1 text-sm">
            <div className="flex gap-2">
              <dt className="text-ink-soft">Ejecuta:</dt>
              <dd>{personName(task.assignee_id)}</dd>
            </div>
            <div className="flex gap-2">
              <dt className="text-ink-soft">Verifica:</dt>
              <dd>{personName(task.verifier_id)}</dd>
            </div>
          </dl>

          {task.acceptance_criteria && (
            <div className="mt-4 border-t border-line pt-3">
              <p className="text-xs font-medium text-ink-soft">Criterios de aceptación</p>
              <p className="mt-1 text-sm whitespace-pre-line">{task.acceptance_criteria}</p>
            </div>
          )}
        </Panel>

        <Panel title="Dependencias">
          {waiting.length > 0 && (
            <p className="mb-2 text-sm text-signal-launch">
              No puede empezar: espera {waiting.length}{" "}
              {waiting.length === 1 ? "tarea" : "tareas"} sin verificar.
            </p>
          )}
          {unlocks > 0 && (
            <p className="mb-2 text-sm text-signal-build">
              Terminarla desbloquea {unlocks} {unlocks === 1 ? "tarea" : "tareas"}.
            </p>
          )}

          {myDeps.length === 0 ? (
            <p className="text-sm text-ink-soft">Esta tarea no depende de ninguna otra.</p>
          ) : (
            <ul className="divide-y divide-line text-sm">
              {myDeps.map((dep) => {
                const other = projectTasks.find((t) => t.id === dep.depends_on_task_id);
                return (
                  <li key={dep.depends_on_task_id} className="flex items-center justify-between gap-2 py-2">
                    <span>
                      <Link href={`/tareas/${dep.depends_on_task_id}`} className="hover:underline">
                        {other?.title ?? "Tarea"}
                      </Link>
                      {other && !isVerifiedDone(other) && (
                        <span className="text-xs text-ink-soft"> · sin verificar</span>
                      )}
                    </span>
                    <ActionForm
                      action={removeDependency}
                      submitLabel="Quitar"
                      variant="secondary"
                      className="flex items-center"
                    >
                      <input type="hidden" name="task_id" value={task.id} />
                      <input type="hidden" name="project_id" value={project.id} />
                      <input type="hidden" name="depends_on_task_id" value={dep.depends_on_task_id} />
                    </ActionForm>
                  </li>
                );
              })}
            </ul>
          )}

          <div className="mt-3 border-t border-line pt-3">
            <ActionForm action={addDependency} submitLabel="Añadir dependencia" variant="secondary">
              <input type="hidden" name="task_id" value={task.id} />
              <Field label="Esta tarea espera a" hint="Se rechazan las dependencias circulares.">
                <select className={inputClass} name="depends_on_task_id" required defaultValue="">
                  <option value="" disabled>
                    Elige una tarea
                  </option>
                  {projectTasks
                    .filter((t) => t.id !== task.id)
                    .filter((t) => !myDeps.some((d) => d.depends_on_task_id === t.id))
                    .map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.title}
                      </option>
                    ))}
                </select>
              </Field>
            </ActionForm>
          </div>
        </Panel>

        <Panel title={`Checklist (${checklistDone} de ${checklist.length})`}>
          <p className="text-xs text-ink-soft">
            Marcar todos los puntos no completa la tarea. El estado lo cambias tú.
          </p>
          {checklist.length > 0 && (
            <ul className="mt-2 divide-y divide-line text-sm">
              {checklist.map((item) => (
                <li key={item.id} className="flex items-center justify-between gap-2 py-1.5">
                  <span className={item.done ? "text-ink-soft line-through" : undefined}>
                    {item.label}
                  </span>
                  <ActionForm
                    action={toggleChecklistItem}
                    submitLabel={item.done ? "Desmarcar" : "Marcar"}
                    variant="secondary"
                    className="flex items-center"
                  >
                    <input type="hidden" name="id" value={item.id} />
                    <input type="hidden" name="task_id" value={task.id} />
                    <input type="hidden" name="done" value={item.done ? "0" : "1"} />
                  </ActionForm>
                </li>
              ))}
            </ul>
          )}
          <div className="mt-3 border-t border-line pt-3">
            <ActionForm action={addChecklistItem} submitLabel="Añadir punto" variant="secondary">
              <input type="hidden" name="task_id" value={task.id} />
              <Field label="Nuevo punto">
                <input className={inputClass} name="label" required maxLength={200} />
              </Field>
            </ActionForm>
          </div>
        </Panel>

        <Panel title={`Evidencia de finalización (${evidence.length})`}>
          {evidence.length === 0 ? (
            <p className="text-sm text-ink-soft">
              Sin evidencias. Una nota, un enlace, un documento o una pull request.
            </p>
          ) : (
            <ul className="divide-y divide-line text-sm">
              {evidence.map((item) => (
                <li key={item.id} className="py-2">
                  <p className="text-xs text-ink-soft">
                    {item.kind} · {formatDate(item.created_at)}
                  </p>
                  {item.content && <p>{item.content}</p>}
                  {item.url && (
                    <a href={item.url} className="underline" target="_blank" rel="noreferrer">
                      {item.url}
                    </a>
                  )}
                </li>
              ))}
            </ul>
          )}
          <div className="mt-3 border-t border-line pt-3">
            <ActionForm action={addEvidence} submitLabel="Añadir evidencia" variant="secondary">
              <input type="hidden" name="task_id" value={task.id} />
              <Field label="Tipo">
                <select className={inputClass} name="kind" defaultValue="nota">
                  {EVIDENCE_KINDS.map((kind) => (
                    <option key={kind} value={kind}>
                      {kind}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Nota">
                <textarea className={inputClass} name="content" rows={2} />
              </Field>
              <Field label="Enlace">
                <input className={inputClass} name="url" type="url" placeholder="https://" />
              </Field>
            </ActionForm>
          </div>
        </Panel>
      </div>

      <Panel title="Editar tarea" description="Cambiar el peso de una tarea verificada retira su verificación.">
        <ActionForm action={updateTask} submitLabel="Guardar tarea">
          <TaskFields projectId={project.id} phases={phases} people={people} task={task} />
        </ActionForm>
      </Panel>

      <Panel title="Borrar tarea" description="Se recalcula el progreso y queda registrado el cambio de alcance.">
        <ActionForm
          action={deleteTask}
          submitLabel="Borrar tarea"
          variant="danger"
          confirm={`¿Borrar "${task.title}"? No se puede deshacer.`}
        >
          <input type="hidden" name="task_id" value={task.id} />
        </ActionForm>
      </Panel>
    </div>
  );
}
