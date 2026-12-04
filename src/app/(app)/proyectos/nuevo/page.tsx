// src/app/(app)/proyectos/nuevo/page.tsx
import Link from "next/link";

import { requireSession } from "@/lib/server/workspace";
import { createProject } from "@/app/actions/projects";
import { PROJECT_STATUSES } from "@/lib/domain/types";
import { PROJECT_STATUS_LABEL } from "@/lib/domain/labels";
import { ActionForm } from "@/components/action-form";
import { Field, Panel, inputClass } from "@/components/ui";

export const dynamic = "force-dynamic";

export default async function NuevoProyectoPage() {
  await requireSession();

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <header>
        <h1 className="text-xl font-semibold tracking-tight">Nuevo proyecto</h1>
        <p className="text-sm text-ink-soft">
          Se crea con cuatro fases editables. Si prefieres arrancar con una estructura completa,{" "}
          <Link href="/plantillas" className="underline">
            usa una plantilla
          </Link>
          .
        </p>
      </header>

      <Panel>
        <ActionForm action={createProject} submitLabel="Crear proyecto" pendingLabel="Creando…">
          <Field label="Nombre">
            <input className={inputClass} name="name" required maxLength={120} />
          </Field>

          <Field label="Descripción">
            <textarea className={inputClass} name="description" rows={3} />
          </Field>

          <Field label="Estado">
            <select className={inputClass} name="status" defaultValue="planificacion">
              {PROJECT_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {PROJECT_STATUS_LABEL[status]}
                </option>
              ))}
            </select>
          </Field>

          <div className="grid gap-3 md:grid-cols-3">
            <Field label="Repositorio">
              <input className={inputClass} name="repo_url" type="url" placeholder="https://" />
            </Field>
            <Field label="Web">
              <input className={inputClass} name="site_url" type="url" placeholder="https://" />
            </Field>
            <Field label="Trello">
              <input className={inputClass} name="trello_url" type="url" placeholder="https://" />
            </Field>
          </div>
        </ActionForm>
      </Panel>
    </div>
  );
}
