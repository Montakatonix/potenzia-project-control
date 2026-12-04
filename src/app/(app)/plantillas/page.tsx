// src/app/(app)/plantillas/page.tsx
import { requireSession } from "@/lib/server/workspace";
import { createProjectFromTemplate, deleteTemplate } from "@/app/actions/templates";
import { planFromTemplate } from "@/lib/domain/templates";
import { PERSON_KIND_LABEL } from "@/lib/domain/labels";
import type { TemplateData } from "@/lib/domain/types";
import { ActionForm } from "@/components/action-form";
import { EmptyState, Field, Panel, inputClass } from "@/components/ui";

export const dynamic = "force-dynamic";

export default async function PlantillasPage() {
  const session = await requireSession();

  const [{ data: templates }, { data: people }] = await Promise.all([
    session.supabase
      .from("templates")
      .select("*")
      .eq("workspace_id", session.workspaceId)
      .order("is_builtin", { ascending: false })
      .order("name"),
    session.supabase.from("people").select("*").eq("workspace_id", session.workspaceId).order("name"),
  ]);

  const list = templates ?? [];

  return (
    <div className="space-y-5">
      <header>
        <h1 className="text-xl font-semibold tracking-tight">Plantillas</h1>
        <p className="text-sm text-ink-soft">
          Replican la estructura de trabajo: fases, tareas, pesos, checklists, criterios y
          dependencias internas. No clonan código, datos ni un negocio.
        </p>
      </header>

      {list.length === 0 ? (
        <EmptyState
          title="No hay plantillas"
          hint="Guarda cualquier proyecto como plantilla desde su pestaña de configuración."
          actionLabel="Ver proyectos"
          actionHref="/panel"
        />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {list.map((template) => {
            const data = template.data as TemplateData;
            const plan = planFromTemplate(data);
            return (
              <Panel
                key={template.id}
                title={template.name}
                description={template.description || undefined}
              >
                <p className="text-sm text-ink-soft">
                  {data.phases.length} fases · {data.tasks.length} tareas ·{" "}
                  {plan.dependencies.length} dependencias ·{" "}
                  {data.tasks.filter((t) => t.category === "lanzamiento").length} de lanzamiento
                  {template.is_builtin ? " · plantilla inicial editable" : ""}
                </p>

                <ul className="mt-2 flex flex-wrap gap-1.5 text-xs text-ink-soft">
                  {data.phases.map((phase) => (
                    <li key={phase.key} className="rounded border border-line px-1.5 py-0.5">
                      {phase.name}
                    </li>
                  ))}
                </ul>

                <div className="mt-4 border-t border-line pt-3">
                  <ActionForm
                    action={createProjectFromTemplate}
                    submitLabel="Crear proyecto"
                    pendingLabel="Creando…"
                  >
                    <input type="hidden" name="template_id" value={template.id} />
                    <Field label="Nombre del proyecto">
                      <input className={inputClass} name="name" required maxLength={120} />
                    </Field>
                    <Field
                      label="Asignar todas las tareas a"
                      hint="Los estados se reinician a pendiente y no se copian fechas ni evidencias."
                    >
                      <select className={inputClass} name="assignee_id" defaultValue="">
                        <option value="">Sin responsable</option>
                        {(people ?? []).map((person) => (
                          <option key={person.id} value={person.id}>
                            {person.name} — {PERSON_KIND_LABEL[person.kind as "yo"]}
                          </option>
                        ))}
                      </select>
                    </Field>
                  </ActionForm>
                </div>

                <div className="mt-3 border-t border-line pt-3">
                  <ActionForm
                    action={deleteTemplate}
                    submitLabel="Borrar plantilla"
                    variant="danger"
                    confirm={`¿Borrar la plantilla "${template.name}"?`}
                  >
                    <input type="hidden" name="id" value={template.id} />
                  </ActionForm>
                </div>
              </Panel>
            );
          })}
        </div>
      )}
    </div>
  );
}
