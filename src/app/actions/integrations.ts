// src/app/actions/integrations.ts
"use server";

import { revalidatePath } from "next/cache";

import { logActivity, requireSession } from "@/lib/server/workspace";
import { fetchGithubIssues, fetchTrelloCards } from "@/lib/server/providers";
import { describeImport } from "@/lib/domain/integrations";
import { githubImportSchema, trelloImportSchema, type ActionState } from "@/lib/schemas";
import type { ExternalItemInput, Provider } from "@/lib/domain/integrations";

function formToObject(formData: FormData): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of formData.entries()) {
    if (typeof value === "string") out[key] = value;
  }
  return out;
}

type ImportCounts = {
  created: number;
  updated: number;
  unchanged: number;
  tasks_created: number;
  review_suggestions: number;
};

/**
 * Toda la importación ocurre dentro de import_external_items: una sola transacción
 * con bloqueo por (proyecto, proveedor). La tarea y su registro externo nacen juntos,
 * así que un fallo parcial no deja tareas huérfanas y dos importaciones simultáneas
 * no duplican nada.
 */
async function runImport(
  projectId: string,
  provider: Provider,
  items: ExternalItemInput[],
  createTasks: boolean,
  mode: "manual" | "automatica",
): Promise<ActionState> {
  const session = await requireSession();

  const payload = items.map((item) => ({
    external_id: item.external_id,
    external_type: item.external_type,
    external_state: item.external_state,
    external_url: item.external_url,
    title: item.title,
    raw: item.raw,
  }));

  const { data, error } = await session.supabase.rpc("import_external_items", {
    p_project_id: projectId,
    p_provider: provider,
    p_items: payload,
    p_create_tasks: createTasks,
  });

  if (error) {
    console.error("import_rpc_failed", { error, provider, projectId });
    if (error.code === "42501") {
      return { ok: false, error: "No tienes acceso a este proyecto." };
    }
    return {
      ok: false,
      error: "La importación ha fallado y se ha revertido entera. No se ha creado nada.",
    };
  }

  const counts = data as ImportCounts;
  const message = describeImport({
    provider,
    mode,
    created: counts.created,
    updated: counts.updated,
    unchanged: counts.unchanged,
    tasksCreated: counts.tasks_created,
    reviewSuggestions: counts.review_suggestions,
  });

  await logActivity(session, {
    projectId,
    type: "importacion",
    summary: message,
    meta: { provider, mode, ...counts },
  });

  revalidatePath(`/proyectos/${projectId}`);
  return { ok: true, message };
}

async function recordFailure(
  projectId: string,
  provider: Provider,
  config: Record<string, unknown>,
  error: string,
  missingCredentials: boolean,
) {
  const session = await requireSession();
  await session.supabase.from("integrations").upsert(
    {
      workspace_id: session.workspaceId,
      project_id: projectId,
      provider,
      config,
      status: missingCredentials ? "no_conectado" : "error",
      last_error: error,
    },
    { onConflict: "project_id,provider" },
  );
  revalidatePath(`/proyectos/${projectId}`);
}

async function saveConfig(
  projectId: string,
  provider: Provider,
  config: Record<string, unknown>,
) {
  const session = await requireSession();
  await session.supabase
    .from("integrations")
    .update({ config })
    .eq("project_id", projectId)
    .eq("provider", provider);
}

export async function importFromGithub(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = githubImportSchema.safeParse(formToObject(formData));
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };

  const result = await fetchGithubIssues(parsed.data.repo);
  if (!result.ok) {
    await recordFailure(
      parsed.data.project_id,
      "github",
      { repo: parsed.data.repo },
      result.error,
      Boolean(result.missingCredentials),
    );
    return { ok: false, error: result.error };
  }

  const state = await runImport(
    parsed.data.project_id,
    "github",
    result.items,
    parsed.data.create_tasks,
    "manual",
  );
  if (state.ok) await saveConfig(parsed.data.project_id, "github", { repo: parsed.data.repo });
  return state;
}

export async function importFromTrello(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = trelloImportSchema.safeParse(formToObject(formData));
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };

  const result = await fetchTrelloCards(parsed.data.board_id);
  if (!result.ok) {
    await recordFailure(
      parsed.data.project_id,
      "trello",
      { board_id: parsed.data.board_id },
      result.error,
      Boolean(result.missingCredentials),
    );
    return { ok: false, error: result.error };
  }

  const state = await runImport(
    parsed.data.project_id,
    "trello",
    result.items,
    parsed.data.create_tasks,
    "manual",
  );
  if (state.ok) {
    await saveConfig(parsed.data.project_id, "trello", {
      board_id: parsed.data.board_id,
      lists: result.meta.lists,
    });
  }
  return state;
}

export async function linkExternalItemToTask(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const itemId = String(formData.get("item_id") ?? "");
  const taskId = String(formData.get("task_id") ?? "");
  const projectId = String(formData.get("project_id") ?? "");
  if (!itemId) return { ok: false, error: "Elemento no válido" };

  const session = await requireSession();
  const { error } = await session.supabase
    .from("external_items")
    .update({ task_id: taskId || null })
    .eq("id", itemId)
    .eq("project_id", projectId);

  if (error) {
    // La clave compuesta impide vincular una tarea de otro proyecto.
    if (error.code === "23503") {
      return { ok: false, error: "Esa tarea pertenece a otro proyecto." };
    }
    return { ok: false, error: "No se pudo vincular el elemento." };
  }

  revalidatePath(`/proyectos/${projectId}`);
  return { ok: true, message: taskId ? "Elemento vinculado" : "Vínculo eliminado" };
}
