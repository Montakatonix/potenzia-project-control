// src/app/(app)/responsables/page.tsx
import Link from "next/link";

import { requireSession } from "@/lib/server/workspace";
import { loadWorkspace } from "@/lib/server/queries";
import { createPerson, deletePerson } from "@/app/actions/templates";
import { computeProgress } from "@/lib/domain/progress";
import { buildAgenda } from "@/lib/domain/next-actions";
import { PERSON_KINDS } from "@/lib/domain/types";
import { PERSON_KIND_LABEL } from "@/lib/domain/labels";
import { ActionForm } from "@/components/action-form";
import { Field, Panel, ProgressBar, inputClass } from "@/components/ui";

export const dynamic = "force-dynamic";

export default async function ResponsablesPage() {
  const session = await requireSession();
  const { people, tasks, dependencies } = await loadWorkspace(session);

  return (
    <div className="space-y-5">
      <header>
        <h1 className="text-xl font-semibold tracking-tight">Responsables</h1>
        <p className="text-sm text-ink-soft">
          Personas y agentes que pueden tener tareas asignadas. No necesitan cuenta para aparecer aquí.
        </p>
      </header>

      <div className="grid gap-4 lg:grid-cols-2">
        {people.map((person) => {
          const own = tasks.filter((t) => t.assignee_id === person.id);
          const agenda = buildAgenda(person.id, tasks, dependencies, new Date());
          return (
            <Panel
              key={person.id}
              title={`${person.name} — ${PERSON_KIND_LABEL[person.kind]}`}
              description={person.email ?? undefined}
              action={
                <Link href={`/mi-trabajo?persona=${person.id}`} className="text-sm underline">
                  Ver su agenda
                </Link>
              }
            >
              {person.kind === "agente_ia" && (
                <p className="mb-2 text-sm text-ink-soft">
                  Conexión:{" "}
                  <strong>
                    {person.agent_connection_status === "conectado" ? "conectado" : "no conectado"}
                  </strong>
                  . Sin integración que lo confirme, no se muestra como trabajando.
                </p>
              )}

              <ProgressBar label="Progreso verificado de sus tareas" result={computeProgress(own)} />

              <ul className="mt-3 space-y-1 text-sm text-ink-soft">
                <li>{own.length} tareas asignadas</li>
                <li>{agenda.actionable.length} accionables · {agenda.overdue.length} vencidas</li>
                <li>{agenda.blocked.length} bloqueadas · {agenda.waiting.length} en espera</li>
              </ul>

              {!person.is_self && (
                <div className="mt-3 border-t border-line pt-3">
                  <ActionForm
                    action={deletePerson}
                    submitLabel="Borrar responsable"
                    variant="danger"
                    confirm={`¿Borrar a ${person.name}? Sus tareas quedarán sin responsable.`}
                  >
                    <input type="hidden" name="id" value={person.id} />
                  </ActionForm>
                </div>
              )}
            </Panel>
          );
        })}
      </div>

      <Panel title="Añadir responsable">
        <ActionForm action={createPerson} submitLabel="Añadir">
          <Field label="Nombre">
            <input className={inputClass} name="name" required maxLength={80} />
          </Field>
          <Field label="Tipo">
            <select className={inputClass} name="kind" defaultValue="colaborador">
              {PERSON_KINDS.map((kind) => (
                <option key={kind} value={kind}>
                  {PERSON_KIND_LABEL[kind]}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Correo" hint="Opcional. No se envía ninguna invitación.">
            <input className={inputClass} name="email" type="email" />
          </Field>
        </ActionForm>
      </Panel>
    </div>
  );
}
