// src/components/task-fields.tsx
import { CATEGORIES, PRIORITIES, TASK_STATUSES, WEIGHTS } from "@/lib/domain/types";
import type { Person, Phase, Task } from "@/lib/domain/types";
import {
  CATEGORY_LABEL,
  PERSON_KIND_LABEL,
  PRIORITY_LABEL,
  TASK_STATUS_LABEL,
} from "@/lib/domain/labels";
import { Field, inputClass } from "./ui";

export function TaskFields({
  projectId,
  phases,
  people,
  task,
}: {
  projectId: string;
  phases: Phase[];
  people: Person[];
  task?: Task;
}) {
  return (
    <div className="grid gap-3 md:grid-cols-2">
      <input type="hidden" name="project_id" value={projectId} />
      {task && <input type="hidden" name="id" value={task.id} />}

      <div className="md:col-span-2">
        <Field label="Título">
          <input className={inputClass} name="title" defaultValue={task?.title} required maxLength={200} />
        </Field>
      </div>

      <div className="md:col-span-2">
        <Field label="Descripción">
          <textarea className={inputClass} name="description" rows={2} defaultValue={task?.description} />
        </Field>
      </div>

      <Field label="Fase">
        <select className={inputClass} name="phase_id" defaultValue={task?.phase_id ?? ""}>
          <option value="">Sin fase</option>
          {phases.map((phase) => (
            <option key={phase.id} value={phase.id}>
              {phase.name}
            </option>
          ))}
        </select>
      </Field>

      <Field label="Categoría de avance" hint="Construcción técnica o preparación para lanzar.">
        <select className={inputClass} name="category" defaultValue={task?.category ?? "construccion"}>
          {CATEGORIES.map((category) => (
            <option key={category} value={category}>
              {CATEGORY_LABEL[category]}
            </option>
          ))}
        </select>
      </Field>

      <Field label="Responsable de ejecutar">
        <select className={inputClass} name="assignee_id" defaultValue={task?.assignee_id ?? ""}>
          <option value="">Sin responsable</option>
          {people.map((person) => (
            <option key={person.id} value={person.id}>
              {person.name} — {PERSON_KIND_LABEL[person.kind]}
            </option>
          ))}
        </select>
      </Field>

      <Field label="Quién verifica" hint="Puede ser la misma persona si trabajas en solitario.">
        <select className={inputClass} name="verifier_id" defaultValue={task?.verifier_id ?? ""}>
          <option value="">Sin verificador</option>
          {people.map((person) => (
            <option key={person.id} value={person.id}>
              {person.name} — {PERSON_KIND_LABEL[person.kind]}
            </option>
          ))}
        </select>
      </Field>

      <Field label="Estado">
        <select className={inputClass} name="status" defaultValue={task?.status ?? "pendiente"}>
          {TASK_STATUSES.map((status) => (
            <option key={status} value={status}>
              {TASK_STATUS_LABEL[status]}
            </option>
          ))}
        </select>
      </Field>

      <Field label="Prioridad">
        <select className={inputClass} name="priority" defaultValue={task?.priority ?? "media"}>
          {PRIORITIES.map((priority) => (
            <option key={priority} value={priority}>
              {PRIORITY_LABEL[priority]}
            </option>
          ))}
        </select>
      </Field>

      <Field label="Peso de esfuerzo" hint="1, 2, 3, 5 u 8. Es lo que pondera el progreso.">
        <select className={inputClass} name="weight" defaultValue={String(task?.weight ?? 3)}>
          {WEIGHTS.map((weight) => (
            <option key={weight} value={weight}>
              {weight}
            </option>
          ))}
        </select>
      </Field>

      <Field label="Fecha límite">
        <input className={inputClass} type="date" name="due_date" defaultValue={task?.due_date ?? ""} />
      </Field>

      <div className="md:col-span-2">
        <Field label="Criterios de aceptación" hint="Qué tiene que ser cierto para dar la tarea por buena.">
          <textarea
            className={inputClass}
            name="acceptance_criteria"
            rows={2}
            defaultValue={task?.acceptance_criteria}
          />
        </Field>
      </div>

      <Field label="Motivo del bloqueo" hint="Obligatorio si el estado es Bloqueada.">
        <input className={inputClass} name="blocked_reason" defaultValue={task?.blocked_reason ?? ""} />
      </Field>

      <Field label="Enlace externo">
        <input
          className={inputClass}
          name="external_url"
          type="url"
          placeholder="https://"
          defaultValue={task?.external_url ?? ""}
        />
      </Field>
    </div>
  );
}
