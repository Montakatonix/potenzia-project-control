// src/components/project-phases.tsx
import { addPhase, deletePhase, renamePhase, setCurrentPhase } from "@/app/actions/projects";
import { computeProgressByPhase } from "@/lib/domain/progress";
import type { Phase, Project, Task } from "@/lib/domain/types";
import { ActionForm } from "./action-form";
import { Field, Panel, ProgressBar, inputClass } from "./ui";

export function ProjectPhases({
  project,
  phases,
  tasks,
}: {
  project: Project;
  phases: Phase[];
  tasks: Task[];
}) {
  const progress = computeProgressByPhase(
    tasks,
    phases.map((p) => p.id),
  );
  const sinFase = tasks.filter((t) => t.phase_id === null).length;

  return (
    <div className="space-y-4">
      <Panel
        title="Fase actual"
        description="Marca en qué punto está el proyecto. Aparece en la tarjeta del panel."
      >
        <ActionForm action={setCurrentPhase} submitLabel="Guardar fase actual" variant="secondary">
          <input type="hidden" name="project_id" value={project.id} />
          <Field label="Fase">
            <select className={inputClass} name="phase_id" defaultValue={project.current_phase_id ?? ""}>
              <option value="">Sin fase definida</option>
              {phases.map((phase) => (
                <option key={phase.id} value={phase.id}>
                  {phase.name}
                </option>
              ))}
            </select>
          </Field>
        </ActionForm>
      </Panel>

      <Panel
        title={`Fases y progreso (${phases.length})`}
        description="Cada proyecto puede tener su propio proceso."
      >
        {phases.length === 0 ? (
          <p className="text-sm text-ink-soft">
            Este proyecto no tiene fases. Añade la primera abajo.
          </p>
        ) : (
          <ul className="space-y-4">
            {phases.map((phase) => (
              <li key={phase.id} className="border-b border-line pb-4 last:border-0 last:pb-0">
                <ProgressBar label={phase.name} result={progress[phase.id]} />
                <div className="mt-2 flex flex-wrap items-end gap-3">
                  <ActionForm
                    action={renamePhase}
                    submitLabel="Renombrar"
                    variant="secondary"
                    className="flex flex-wrap items-end gap-2"
                  >
                    <input type="hidden" name="id" value={phase.id} />
                    <input type="hidden" name="project_id" value={project.id} />
                    <label className="text-sm">
                      <span className="sr-only">Nombre de la fase</span>
                      <input className={inputClass} name="name" defaultValue={phase.name} required />
                    </label>
                  </ActionForm>

                  <ActionForm
                    action={deletePhase}
                    submitLabel="Borrar fase"
                    variant="danger"
                    confirm={`¿Borrar la fase "${phase.name}"? Sus tareas quedarán sin fase.`}
                    className="flex items-end gap-2"
                  >
                    <input type="hidden" name="id" value={phase.id} />
                    <input type="hidden" name="project_id" value={project.id} />
                  </ActionForm>
                </div>
              </li>
            ))}
          </ul>
        )}

        {sinFase > 0 && (
          <div className="mt-4 border-t border-line pt-4">
            <ProgressBar label={`Sin fase (${sinFase} tareas)`} result={progress["__sin_fase__"]} />
          </div>
        )}
      </Panel>

      <Panel title="Añadir fase">
        <ActionForm action={addPhase} submitLabel="Añadir fase" variant="secondary">
          <input type="hidden" name="project_id" value={project.id} />
          <Field label="Nombre">
            <input className={inputClass} name="name" required maxLength={80} />
          </Field>
        </ActionForm>
      </Panel>
    </div>
  );
}
