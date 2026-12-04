// src/components/integrations-panel.tsx
import { importFromGithub, importFromTrello } from "@/app/actions/integrations";
import { formatDate } from "@/lib/domain/labels";
import type { ExternalItem, Integration } from "@/lib/domain/types";
import { ActionForm } from "./action-form";
import { Field, Panel, inputClass } from "./ui";

function StatusLine({ integration }: { integration: Integration | undefined }) {
  if (!integration || integration.status === "no_conectado") {
    return (
      <p className="text-sm text-ink-soft">
        Estado: <strong>No conectado</strong>. Falta la credencial en el servidor o no se ha
        importado todavía.
      </p>
    );
  }
  if (integration.status === "error") {
    return (
      <p className="text-sm text-signal-block">
        Estado: <strong>Error</strong>. {integration.last_error}
      </p>
    );
  }
  return (
    <p className="text-sm text-signal-build">
      Estado: <strong>Conectado</strong>. Última sincronización{" "}
      {formatDate(integration.last_synced_at)}.
    </p>
  );
}

export function IntegrationsPanel({
  projectId,
  integrations,
  externalItems,
}: {
  projectId: string;
  integrations: Integration[];
  externalItems: ExternalItem[];
}) {
  const github = integrations.find((i) => i.provider === "github");
  const trello = integrations.find((i) => i.provider === "trello");

  return (
    <div className="space-y-4">
      <Panel title="GitHub" description="Importación de lectura de issues y pull requests">
        <StatusLine integration={github} />
        <ActionForm
          action={importFromGithub}
          submitLabel="Importar de GitHub"
          pendingLabel="Importando…"
          className="mt-3 space-y-3"
        >
          <input type="hidden" name="project_id" value={projectId} />
          <Field label="Repositorio" hint="Formato usuario/repositorio. Ejemplo: acme/tienda.">
            <input
              className={inputClass}
              name="repo"
              defaultValue={(github?.config?.repo as string) ?? ""}
              placeholder="usuario/repositorio"
              required
            />
          </Field>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="create_tasks" value="true" />
            Crear una tarea interna por cada elemento nuevo
          </label>
        </ActionForm>
        <p className="mt-3 text-xs text-ink-soft">
          Importación manual y de lectura. Un issue cerrado o una PR fusionada actualizan el
          registro externo; si esa importación crea una tarea nueva, nace en &quot;En revisión&quot;.
          Sobre una tarea que ya existe no se cambia nada: el aviso queda en el registro externo
          para que lo revises. Ninguna importación completa ni verifica una tarea.
        </p>
      </Panel>

      <Panel title="Trello" description="Importación de tarjetas de un tablero">
        <StatusLine integration={trello} />
        <ActionForm
          action={importFromTrello}
          submitLabel="Importar de Trello"
          pendingLabel="Importando…"
          className="mt-3 space-y-3"
        >
          <input type="hidden" name="project_id" value={projectId} />
          <Field
            label="Identificador del tablero"
            hint="Está en la URL del tablero: trello.com/b/IDENTIFICADOR/nombre."
          >
            <input
              className={inputClass}
              name="board_id"
              defaultValue={(trello?.config?.board_id as string) ?? ""}
              required
            />
          </Field>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="create_tasks" value="true" />
            Crear una tarea interna por cada tarjeta nueva
          </label>
        </ActionForm>
        <p className="mt-3 text-xs text-ink-soft">
          Las listas se mapean a estados internos solo al crear una tarea nueva: una lista
          &quot;Done&quot; entra como &quot;En revisión&quot;, nunca como completada. Repetir la
          importación no duplica tarjetas ni tareas: todo ocurre en una única transacción con la
          clave (proyecto, proveedor, identificador).
        </p>
      </Panel>

      <Panel title="Qué campo controla cada sistema">
        <table className="w-full text-sm">
          <thead className="text-left text-xs text-ink-soft">
            <tr className="border-b border-line">
              <th className="py-1.5 pr-3 font-medium">Campo</th>
              <th className="py-1.5 font-medium">Lo controla</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            <tr>
              <td className="py-1.5 pr-3">Título y estado externo del elemento</td>
              <td className="py-1.5">GitHub o Trello (se sobrescribe en cada importación)</td>
            </tr>
            <tr>
              <td className="py-1.5 pr-3">Estado interno, peso, prioridad, fase, responsable</td>
              <td className="py-1.5">Project Control (la importación no los toca)</td>
            </tr>
            <tr>
              <td className="py-1.5 pr-3">Verificación y progreso</td>
              <td className="py-1.5">Solo una persona, desde la ficha de la tarea</td>
            </tr>
            <tr>
              <td className="py-1.5 pr-3">Vínculo elemento ↔ tarea</td>
              <td className="py-1.5">Project Control</td>
            </tr>
            <tr>
              <td className="py-1.5 pr-3">Estado de tareas ya existentes</td>
              <td className="py-1.5">Nadie automáticamente: la importación no lo toca</td>
            </tr>
          </tbody>
        </table>
        <p className="mt-3 text-xs text-ink-soft">
          La v1 es de lectura. La escritura hacia GitHub y Trello queda fuera hasta resolver
          conflictos de edición simultánea.
        </p>
      </Panel>

      <Panel title={`Elementos importados (${externalItems.length})`}>
        {externalItems.length === 0 ? (
          <p className="text-sm text-ink-soft">
            Nada importado todavía. Al importar aparecen aquí con su estado externo.
          </p>
        ) : (
          <ul className="divide-y divide-line text-sm">
            {externalItems.map((item) => (
              <li key={item.id} className="flex flex-wrap items-baseline justify-between gap-2 py-2">
                <span>
                  {item.external_url ? (
                    <a href={item.external_url} className="underline" target="_blank" rel="noreferrer">
                      {item.title}
                    </a>
                  ) : (
                    item.title
                  )}
                  <span className="text-xs text-ink-soft">
                    {" "}
                    · {item.provider} · {item.external_id}
                  </span>
                </span>
                <span className="text-xs text-ink-soft">
                  {item.external_state ?? "sin estado"} · {formatDate(item.synced_at)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
