// src/components/project-settings.tsx
import { archiveProject, deleteProject, updateProject } from "@/app/actions/projects";
import { saveProjectAsTemplate } from "@/app/actions/templates";
import { PROJECT_STATUSES } from "@/lib/domain/types";
import { PROJECT_STATUS_LABEL } from "@/lib/domain/labels";
import type { Project } from "@/lib/domain/types";
import { ActionForm } from "./action-form";
import { Field, Panel, inputClass } from "./ui";

export function ProjectSettings({ project }: { project: Project }) {
  return (
    <div className="space-y-4">
      <Panel title="Datos del proyecto">
        <ActionForm action={updateProject} submitLabel="Guardar cambios">
          <input type="hidden" name="id" value={project.id} />
          <Field label="Nombre">
            <input className={inputClass} name="name" defaultValue={project.name} required />
          </Field>
          <Field label="Descripción">
            <textarea
              className={inputClass}
              name="description"
              rows={3}
              defaultValue={project.description}
            />
          </Field>
          <Field label="Estado">
            <select className={inputClass} name="status" defaultValue={project.status}>
              {PROJECT_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {PROJECT_STATUS_LABEL[status]}
                </option>
              ))}
            </select>
          </Field>
          <div className="grid gap-3 md:grid-cols-3">
            <Field label="Repositorio">
              <input
                className={inputClass}
                name="repo_url"
                type="url"
                defaultValue={project.repo_url ?? ""}
                placeholder="https://"
              />
            </Field>
            <Field label="Web">
              <input
                className={inputClass}
                name="site_url"
                type="url"
                defaultValue={project.site_url ?? ""}
                placeholder="https://"
              />
            </Field>
            <Field label="Trello">
              <input
                className={inputClass}
                name="trello_url"
                type="url"
                defaultValue={project.trello_url ?? ""}
                placeholder="https://"
              />
            </Field>
          </div>
        </ActionForm>
      </Panel>

      <Panel
        title="Guardar como plantilla"
        description="Copia fases, tareas, pesos, checklists, criterios y dependencias internas. No copia evidencias, historial, fechas, responsables ni conexiones externas."
      >
        <ActionForm action={saveProjectAsTemplate} submitLabel="Guardar plantilla" variant="secondary">
          <input type="hidden" name="project_id" value={project.id} />
          <Field label="Nombre de la plantilla">
            <input className={inputClass} name="name" defaultValue={`${project.name} (plantilla)`} required />
          </Field>
          <Field label="Descripción">
            <input className={inputClass} name="description" maxLength={500} />
          </Field>
        </ActionForm>
      </Panel>

      <Panel
        title={project.archived_at ? "Restaurar proyecto" : "Archivar proyecto"}
        description={
          project.archived_at
            ? "Está archivado: no aparece en el panel."
            : "Deja de aparecer en el panel, pero no se borra nada."
        }
      >
        <ActionForm
          action={archiveProject}
          submitLabel={project.archived_at ? "Restaurar" : "Archivar"}
          variant="secondary"
          confirm={
            project.archived_at
              ? undefined
              : "¿Archivar el proyecto? Dejará de aparecer en el panel."
          }
        >
          <input type="hidden" name="id" value={project.id} />
          {project.archived_at && <input type="hidden" name="restore" value="1" />}
        </ActionForm>
      </Panel>

      <Panel
        title="Borrar proyecto"
        description="Borra el proyecto y todas sus fases, tareas, dependencias, evidencias e historial. No se puede deshacer."
      >
        <ActionForm
          action={deleteProject}
          submitLabel="Borrar definitivamente"
          variant="danger"
          confirm={`¿Borrar "${project.name}" y todo su contenido? Esta acción no se puede deshacer.`}
        >
          <input type="hidden" name="id" value={project.id} />
          <input type="hidden" name="nombre" value={project.name} />
          <Field label={`Escribe "${project.name}" para confirmar`}>
            <input className={inputClass} name="confirmacion" required />
          </Field>
        </ActionForm>
      </Panel>
    </div>
  );
}
