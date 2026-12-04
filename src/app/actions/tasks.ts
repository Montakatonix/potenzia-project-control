// src/app/actions/tasks.ts
"use server";

import { revalidatePath } from "next/cache";

import { logActivity, requireSession } from "@/lib/server/workspace";
import { wouldCreateCycle } from "@/lib/domain/dependencies";
import {
  checklistSchema,
  dependencySchema,
  evidenceSchema,
  statusChangeSchema,
  taskSchema,
  type ActionState,
} from "@/lib/schemas";
import type { Dependency } from "@/lib/domain/types";

function formToObject(formData: FormData): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of formData.entries()) {
    if (typeof value === "string") out[key] = value;
  }
  return out;
}

function refresh(projectId: string, taskId?: string) {
  revalidatePath("/panel");
  revalidatePath("/mi-trabajo");
  revalidatePath(`/proyectos/${projectId}`);
  if (taskId) revalidatePath(`/tareas/${taskId}`);
}

export async function createTask(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = taskSchema.safeParse(formToObject(formData));
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };

  const data = parsed.data;
  if (data.status === "bloqueada" && !data.blocked_reason) {
    return { ok: false, error: "Una tarea bloqueada necesita un motivo." };
  }

  const session = await requireSession();
  const { count } = await session.supabase
    .from("tasks")
    .select("id", { count: "exact", head: true })
    .eq("project_id", data.project_id);

  const { data: task, error } = await session.supabase
    .from("tasks")
    .insert({ ...data, position: count ?? 0 })
    .select("id, title, weight")
    .single();

  if (error) {
    console.error("task_create_failed", { error });
    if (error.code === "23503") {
      return {
        ok: false,
        error: "La fase o el responsable elegidos no pertenecen a este proyecto.",
      };
    }
    return { ok: false, error: "No se pudo crear la tarea." };
  }

  await logActivity(session, {
    projectId: data.project_id,
    taskId: task.id,
    type: "alcance",
    summary: `Alcance ampliado: "${task.title}" (+${task.weight} de peso)`,
    meta: { delta: task.weight },
  });

  refresh(data.project_id, task.id);
  return { ok: true, message: "Tarea creada" };
}

export async function updateTask(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const id = String(formData.get("id") ?? "");
  const parsed = taskSchema.safeParse(formToObject(formData));
  if (!id || !parsed.success) {
    return { ok: false, error: parsed.success ? "Tarea no válida" : parsed.error.issues[0].message };
  }

  const data = parsed.data;
  if (data.status === "bloqueada" && !data.blocked_reason) {
    return { ok: false, error: "Una tarea bloqueada necesita un motivo." };
  }

  const session = await requireSession();
  const { data: before, error: beforeError } = await session.supabase
    .from("tasks")
    .select("weight, status, verified_at, title")
    .eq("id", id)
    .maybeSingle();

  if (beforeError) {
    console.error("task_read_failed", { beforeError, id });
    return { ok: false, error: "No se pudo leer la tarea." };
  }
  if (!before) return { ok: false, error: "Tarea no encontrada" };

  // La retirada de verificación por cambio de alcance la aplica la base de datos
  // (trigger retire_verification_on_scope_change), que además registra el motivo.
  const { data: after, error } = await session.supabase
    .from("tasks")
    .update({
      ...data,
      ...(data.status !== "bloqueada" ? { blocked_reason: null } : {}),
    })
    .eq("id", id)
    .select("verified_at, verification_retired_reason")
    .maybeSingle();

  if (error) {
    console.error("task_update_failed", { error, id });
    if (error.code === "23503") {
      return {
        ok: false,
        error: "La fase o el responsable elegidos no pertenecen a este proyecto.",
      };
    }
    return { ok: false, error: "No se pudo guardar la tarea." };
  }

  const dropsVerification = before.verified_at !== null && after?.verified_at === null;

  if (before.weight !== data.weight) {
    await logActivity(session, {
      projectId: data.project_id,
      taskId: id,
      type: "alcance",
      summary: `Peso de "${data.title}" de ${before.weight} a ${data.weight}`,
      meta: { delta: data.weight - before.weight },
    });
  }

  refresh(data.project_id, id);
  return {
    ok: true,
    message: dropsVerification
      ? `Tarea guardada. Se ha retirado la verificación: ${after?.verification_retired_reason ?? "cambió el alcance"}.`
      : "Tarea guardada",
  };
}

export async function changeStatus(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = statusChangeSchema.safeParse(formToObject(formData));
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };

  const { task_id, status, blocked_reason } = parsed.data;
  if (status === "bloqueada" && blocked_reason.trim() === "") {
    return { ok: false, error: "Indica el motivo del bloqueo." };
  }

  const session = await requireSession();
  const { data: task } = await session.supabase
    .from("tasks")
    .select("project_id, title, status")
    .eq("id", task_id)
    .maybeSingle();
  if (!task) return { ok: false, error: "Tarea no encontrada" };

  // Salir de 'completada' retira la verificación. Lo hace el trigger de la base de datos,
  // que deja constancia del motivo; aquí no se toca verified_at para no enmascararlo.
  const { error } = await session.supabase
    .from("tasks")
    .update({
      status,
      blocked_reason: status === "bloqueada" ? blocked_reason.trim() : null,
    })
    .eq("id", task_id);

  if (error) {
    console.error("task_status_failed", { error, task_id });
    return { ok: false, error: "No se pudo cambiar el estado." };
  }

  await logActivity(session, {
    projectId: task.project_id,
    taskId: task_id,
    type: "estado",
    summary: `"${task.title}": ${task.status} → ${status}`,
  });

  refresh(task.project_id, task_id);
  return { ok: true, message: "Estado actualizado" };
}

/** Verificar es un acto explícito y con firma: quién y cuándo. */
export async function verifyTask(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const taskId = String(formData.get("task_id") ?? "");
  const undo = formData.get("undo") === "1";
  if (!taskId) return { ok: false, error: "Tarea no válida" };

  const session = await requireSession();
  const { data: task } = await session.supabase
    .from("tasks")
    .select("project_id, title, status")
    .eq("id", taskId)
    .maybeSingle();
  if (!task) return { ok: false, error: "Tarea no encontrada" };

  if (!undo && task.status !== "completada") {
    return { ok: false, error: "Solo se verifican tareas completadas. Complétala primero." };
  }

  const { error } = await session.supabase
    .from("tasks")
    .update(
      undo
        ? { verified_at: null, verified_by: null }
        : { verified_at: new Date().toISOString(), verified_by: session.selfPersonId },
    )
    .eq("id", taskId);

  if (error) return { ok: false, error: "No se pudo verificar la tarea." };

  await logActivity(session, {
    projectId: task.project_id,
    taskId,
    type: undo ? "verificacion_retirada" : "verificacion",
    summary: undo
      ? `Verificación retirada de "${task.title}"`
      : `"${task.title}" verificada`,
  });

  refresh(task.project_id, taskId);
  return { ok: true, message: undo ? "Verificación retirada" : "Tarea verificada" };
}

export async function deleteTask(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const taskId = String(formData.get("task_id") ?? "");
  if (!taskId) return { ok: false, error: "Tarea no válida" };

  const session = await requireSession();
  const { data: task } = await session.supabase
    .from("tasks")
    .select("project_id, title, weight")
    .eq("id", taskId)
    .maybeSingle();
  if (!task) return { ok: false, error: "Tarea no encontrada" };

  const { error } = await session.supabase.from("tasks").delete().eq("id", taskId);
  if (error) return { ok: false, error: "No se pudo borrar la tarea." };

  await logActivity(session, {
    projectId: task.project_id,
    type: "alcance",
    summary: `Alcance reducido: "${task.title}" borrada (−${task.weight} de peso)`,
    meta: { delta: -task.weight },
  });

  refresh(task.project_id);
  return { ok: true, message: "Tarea borrada" };
}

export async function addChecklistItem(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = checklistSchema.safeParse(formToObject(formData));
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };

  const session = await requireSession();
  const { count } = await session.supabase
    .from("checklist_items")
    .select("id", { count: "exact", head: true })
    .eq("task_id", parsed.data.task_id);

  const { error } = await session.supabase
    .from("checklist_items")
    .insert({ ...parsed.data, position: count ?? 0 });

  if (error) return { ok: false, error: "No se pudo añadir el punto." };

  revalidatePath(`/tareas/${parsed.data.task_id}`);
  return { ok: true, message: "Punto añadido" };
}

export async function toggleChecklistItem(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const id = String(formData.get("id") ?? "");
  const taskId = String(formData.get("task_id") ?? "");
  const done = formData.get("done") === "1";
  if (!id) return { ok: false, error: "Punto no válido" };

  const session = await requireSession();
  const { error } = await session.supabase.from("checklist_items").update({ done }).eq("id", id);
  if (error) return { ok: false, error: "No se pudo actualizar el punto." };

  // Marcar todo el checklist no completa la tarea: eso lo decide una persona.
  revalidatePath(`/tareas/${taskId}`);
  return { ok: true };
}

export async function addEvidence(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = evidenceSchema.safeParse(formToObject(formData));
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  if (!parsed.data.content && !parsed.data.url) {
    return { ok: false, error: "Añade una nota o un enlace." };
  }

  const session = await requireSession();
  const { error } = await session.supabase.from("evidence").insert(parsed.data);
  if (error) return { ok: false, error: "No se pudo guardar la evidencia." };

  const { data: task } = await session.supabase
    .from("tasks")
    .select("project_id, title")
    .eq("id", parsed.data.task_id)
    .maybeSingle();

  if (task) {
    await logActivity(session, {
      projectId: task.project_id,
      taskId: parsed.data.task_id,
      type: "evidencia",
      summary: `Evidencia añadida a "${task.title}"`,
    });
  }

  revalidatePath(`/tareas/${parsed.data.task_id}`);
  return { ok: true, message: "Evidencia guardada" };
}

export async function addDependency(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = dependencySchema.safeParse(formToObject(formData));
  if (!parsed.success) return { ok: false, error: "Selecciona una tarea válida." };

  const { task_id, depends_on_task_id } = parsed.data;
  if (task_id === depends_on_task_id) {
    return { ok: false, error: "Una tarea no puede depender de sí misma." };
  }

  const session = await requireSession();
  const { data: task } = await session.supabase
    .from("tasks")
    .select("project_id")
    .eq("id", task_id)
    .maybeSingle();
  if (!task) return { ok: false, error: "Tarea no encontrada" };

  const { data: projectTasks } = await session.supabase
    .from("tasks")
    .select("id")
    .eq("project_id", task.project_id);

  const ids = (projectTasks ?? []).map((t) => t.id);
  const { data: existing } = await session.supabase
    .from("task_dependencies")
    .select("task_id, depends_on_task_id")
    .in("task_id", ids);

  if (wouldCreateCycle((existing ?? []) as Dependency[], task_id, depends_on_task_id)) {
    return { ok: false, error: "Esa dependencia crearía un ciclo. No se ha guardado." };
  }

  const { error } = await session.supabase
    .from("task_dependencies")
    .insert({ task_id, depends_on_task_id });

  if (error) {
    if (error.code === "23505") return { ok: false, error: "Esa dependencia ya existe." };
    console.error("dependency_create_failed", { error });
    return { ok: false, error: "No se pudo crear la dependencia." };
  }

  refresh(task.project_id, task_id);
  return { ok: true, message: "Dependencia añadida" };
}

export async function removeDependency(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const taskId = String(formData.get("task_id") ?? "");
  const dependsOn = String(formData.get("depends_on_task_id") ?? "");
  const projectId = String(formData.get("project_id") ?? "");
  if (!taskId || !dependsOn) return { ok: false, error: "Dependencia no válida" };

  const session = await requireSession();
  const { error } = await session.supabase
    .from("task_dependencies")
    .delete()
    .eq("task_id", taskId)
    .eq("depends_on_task_id", dependsOn);

  if (error) return { ok: false, error: "No se pudo quitar la dependencia." };

  refresh(projectId, taskId);
  return { ok: true, message: "Dependencia eliminada" };
}
