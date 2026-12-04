// src/app/actions/projects.ts
"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { logActivity, requireSession } from "@/lib/server/workspace";
import { phaseSchema, projectSchema, type ActionState } from "@/lib/schemas";

const DEFAULT_PHASES = ["Planificación", "Construcción", "Pruebas", "Lanzamiento"];

function formToObject(formData: FormData): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of formData.entries()) {
    if (typeof value === "string") out[key] = value;
  }
  return out;
}

export async function createProject(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = projectSchema.safeParse(formToObject(formData));
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Datos no válidos" };
  }

  const session = await requireSession();
  const { data: project, error } = await session.supabase
    .from("projects")
    .insert({ ...parsed.data, workspace_id: session.workspaceId })
    .select("id, name")
    .single();

  if (error) {
    console.error("project_create_failed", { error });
    return { ok: false, error: "No se pudo crear el proyecto." };
  }

  const { data: phases } = await session.supabase
    .from("phases")
    .insert(
      DEFAULT_PHASES.map((name, position) => ({ project_id: project.id, name, position })),
    )
    .select("id, position");

  const first = (phases ?? []).find((p) => p.position === 0);
  if (first) {
    await session.supabase
      .from("projects")
      .update({ current_phase_id: first.id })
      .eq("id", project.id);
  }

  await logActivity(session, {
    projectId: project.id,
    type: "proyecto_creado",
    summary: `Proyecto "${project.name}" creado`,
  });

  revalidatePath("/panel");
  redirect(`/proyectos/${project.id}`);
}

export async function updateProject(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const id = String(formData.get("id") ?? "");
  const parsed = projectSchema.safeParse(formToObject(formData));
  if (!id || !parsed.success) {
    return { ok: false, error: parsed.success ? "Proyecto no válido" : parsed.error.issues[0].message };
  }

  const session = await requireSession();
  const { error } = await session.supabase
    .from("projects")
    .update(parsed.data)
    .eq("id", id)
    .eq("workspace_id", session.workspaceId);

  if (error) {
    console.error("project_update_failed", { error, id });
    return { ok: false, error: "No se pudo guardar el proyecto." };
  }

  await logActivity(session, {
    projectId: id,
    type: "proyecto_actualizado",
    summary: `Ajustes del proyecto actualizados`,
  });

  revalidatePath(`/proyectos/${id}`);
  revalidatePath("/panel");
  return { ok: true, message: "Proyecto guardado" };
}

export async function archiveProject(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const id = String(formData.get("id") ?? "");
  const restore = formData.get("restore") === "1";
  if (!id) return { ok: false, error: "Proyecto no válido" };

  const session = await requireSession();
  const { error } = await session.supabase
    .from("projects")
    .update({ archived_at: restore ? null : new Date().toISOString() })
    .eq("id", id)
    .eq("workspace_id", session.workspaceId);

  if (error) return { ok: false, error: "No se pudo archivar el proyecto." };

  await logActivity(session, {
    projectId: id,
    type: restore ? "proyecto_restaurado" : "proyecto_archivado",
    summary: restore ? "Proyecto restaurado" : "Proyecto archivado",
  });

  revalidatePath("/panel");
  revalidatePath(`/proyectos/${id}`);
  return { ok: true, message: restore ? "Proyecto restaurado" : "Proyecto archivado" };
}

export async function deleteProject(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const id = String(formData.get("id") ?? "");
  const confirmation = String(formData.get("confirmacion") ?? "").trim();
  const expected = String(formData.get("nombre") ?? "").trim();

  if (!id) return { ok: false, error: "Proyecto no válido" };
  if (confirmation !== expected) {
    return { ok: false, error: `Escribe "${expected}" para confirmar el borrado.` };
  }

  const session = await requireSession();
  const { error } = await session.supabase
    .from("projects")
    .delete()
    .eq("id", id)
    .eq("workspace_id", session.workspaceId);

  if (error) {
    console.error("project_delete_failed", { error, id });
    return { ok: false, error: "No se pudo borrar el proyecto." };
  }

  revalidatePath("/panel");
  redirect("/panel");
}

export async function addPhase(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = phaseSchema.safeParse(formToObject(formData));
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };

  const session = await requireSession();
  const { count } = await session.supabase
    .from("phases")
    .select("id", { count: "exact", head: true })
    .eq("project_id", parsed.data.project_id);

  const { error } = await session.supabase
    .from("phases")
    .insert({ ...parsed.data, position: count ?? 0 });

  if (error) return { ok: false, error: "No se pudo crear la fase." };

  revalidatePath(`/proyectos/${parsed.data.project_id}`);
  return { ok: true, message: "Fase creada" };
}

export async function renamePhase(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const id = String(formData.get("id") ?? "");
  const projectId = String(formData.get("project_id") ?? "");
  const name = String(formData.get("name") ?? "").trim();
  if (!id || !name) return { ok: false, error: "Nombre no válido" };

  const session = await requireSession();
  const { error } = await session.supabase.from("phases").update({ name }).eq("id", id);
  if (error) return { ok: false, error: "No se pudo renombrar la fase." };

  revalidatePath(`/proyectos/${projectId}`);
  return { ok: true, message: "Fase renombrada" };
}

export async function deletePhase(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const id = String(formData.get("id") ?? "");
  const projectId = String(formData.get("project_id") ?? "");
  if (!id) return { ok: false, error: "Fase no válida" };

  const session = await requireSession();
  const { error } = await session.supabase.from("phases").delete().eq("id", id);
  if (error) return { ok: false, error: "No se pudo borrar la fase." };

  await logActivity(session, {
    projectId,
    type: "fase_borrada",
    summary: "Fase borrada; sus tareas quedan sin fase",
  });

  revalidatePath(`/proyectos/${projectId}`);
  return { ok: true, message: "Fase borrada. Sus tareas quedan sin fase." };
}

export async function setCurrentPhase(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const projectId = String(formData.get("project_id") ?? "");
  const phaseId = String(formData.get("phase_id") ?? "");
  if (!projectId) return { ok: false, error: "Proyecto no válido" };

  const session = await requireSession();
  const { error } = await session.supabase
    .from("projects")
    .update({ current_phase_id: phaseId || null })
    .eq("id", projectId)
    .eq("workspace_id", session.workspaceId);

  if (error) return { ok: false, error: "No se pudo cambiar la fase actual." };

  revalidatePath(`/proyectos/${projectId}`);
  revalidatePath("/panel");
  return { ok: true, message: "Fase actual actualizada" };
}
