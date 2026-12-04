// src/app/actions/templates.ts
"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { logActivity, requireSession } from "@/lib/server/workspace";
import { planFromTemplate, projectToTemplateData } from "@/lib/domain/templates";
import {
  personSchema,
  projectFromTemplateSchema,
  templateFromProjectSchema,
  type ActionState,
} from "@/lib/schemas";
import type { ChecklistItem, Dependency, Phase, Task, TemplateData } from "@/lib/domain/types";

function formToObject(formData: FormData): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of formData.entries()) {
    if (typeof value === "string") out[key] = value;
  }
  return out;
}

export async function createPerson(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = personSchema.safeParse(formToObject(formData));
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };

  const session = await requireSession();
  const { error } = await session.supabase
    .from("people")
    .insert({ ...parsed.data, workspace_id: session.workspaceId });

  if (error) return { ok: false, error: "No se pudo crear el responsable." };

  revalidatePath("/responsables");
  return { ok: true, message: "Responsable añadido" };
}

export async function deletePerson(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const id = String(formData.get("id") ?? "");
  if (!id) return { ok: false, error: "Responsable no válido" };

  const session = await requireSession();
  const { data: person } = await session.supabase
    .from("people")
    .select("is_self")
    .eq("id", id)
    .maybeSingle();

  if (person?.is_self) return { ok: false, error: "No puedes borrar tu propia ficha." };

  const { error } = await session.supabase
    .from("people")
    .delete()
    .eq("id", id)
    .eq("workspace_id", session.workspaceId);

  if (error) return { ok: false, error: "No se pudo borrar el responsable." };

  revalidatePath("/responsables");
  return { ok: true, message: "Responsable borrado. Sus tareas quedan sin responsable." };
}

/** Guarda la estructura de un proyecto: fases, tareas, pesos, checklists, criterios y dependencias. */
export async function saveProjectAsTemplate(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = templateFromProjectSchema.safeParse(formToObject(formData));
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };

  const session = await requireSession();
  const { project_id, name, description } = parsed.data;

  const { data: project } = await session.supabase
    .from("projects")
    .select("id")
    .eq("id", project_id)
    .eq("workspace_id", session.workspaceId)
    .maybeSingle();
  if (!project) return { ok: false, error: "Proyecto no encontrado" };

  const [{ data: phases }, { data: tasks }] = await Promise.all([
    session.supabase.from("phases").select("*").eq("project_id", project_id),
    session.supabase.from("tasks").select("*").eq("project_id", project_id),
  ]);

  const taskIds = (tasks ?? []).map((t) => t.id);
  const [{ data: deps }, { data: checklists }] = await Promise.all([
    taskIds.length
      ? session.supabase
          .from("task_dependencies")
          .select("task_id, depends_on_task_id")
          .in("task_id", taskIds)
      : Promise.resolve({ data: [] as Dependency[] }),
    taskIds.length
      ? session.supabase.from("checklist_items").select("*").in("task_id", taskIds)
      : Promise.resolve({ data: [] as ChecklistItem[] }),
  ]);

  const data = projectToTemplateData(
    (phases ?? []) as Phase[],
    (tasks ?? []) as Task[],
    (deps ?? []) as Dependency[],
    (checklists ?? []) as ChecklistItem[],
  );

  const { error } = await session.supabase.from("templates").insert({
    workspace_id: session.workspaceId,
    name,
    description,
    data,
    source_project_id: project_id,
  });

  if (error) {
    console.error("template_save_failed", { error });
    return { ok: false, error: "No se pudo guardar la plantilla." };
  }

  revalidatePath("/plantillas");
  return {
    ok: true,
    message: `Plantilla "${name}" guardada con ${data.phases.length} fases y ${data.tasks.length} tareas.`,
  };
}

export async function createProjectFromTemplate(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = projectFromTemplateSchema.safeParse(formToObject(formData));
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };

  const session = await requireSession();
  const { template_id, name, assignee_id } = parsed.data;

  const { data: template } = await session.supabase
    .from("templates")
    .select("id, name, data")
    .eq("id", template_id)
    .eq("workspace_id", session.workspaceId)
    .maybeSingle();
  if (!template) return { ok: false, error: "Plantilla no encontrada" };

  const plan = planFromTemplate(template.data as TemplateData);

  const { data: project, error: projectError } = await session.supabase
    .from("projects")
    .insert({
      workspace_id: session.workspaceId,
      name,
      description: `Creado desde la plantilla "${template.name}".`,
      status: "planificacion",
    })
    .select("id")
    .single();

  if (projectError || !project) {
    console.error("project_from_template_failed", { projectError });
    return { ok: false, error: "No se pudo crear el proyecto." };
  }

  const { data: insertedPhases, error: phaseError } = await session.supabase
    .from("phases")
    .insert(plan.phases.map((p) => ({ project_id: project.id, name: p.name, position: p.position })))
    .select("id, position");

  if (phaseError) {
    await session.supabase.from("projects").delete().eq("id", project.id);
    return { ok: false, error: "No se pudieron crear las fases." };
  }

  const phaseIdByKey = new Map<string, string>();
  plan.phases.forEach((p) => {
    const match = (insertedPhases ?? []).find((ip) => ip.position === p.position);
    if (match) phaseIdByKey.set(p.key, match.id);
  });

  const { data: insertedTasks, error: taskError } = await session.supabase
    .from("tasks")
    .insert(
      plan.tasks.map((t) => ({
        project_id: project.id,
        phase_id: t.phaseKey ? (phaseIdByKey.get(t.phaseKey) ?? null) : null,
        title: t.title,
        description: t.description,
        weight: t.weight,
        category: t.category,
        priority: t.priority,
        acceptance_criteria: t.acceptance_criteria,
        status: t.status,
        due_date: null,
        assignee_id: assignee_id ?? null,
        position: t.position,
      })),
    )
    .select("id, position");

  if (taskError) {
    await session.supabase.from("projects").delete().eq("id", project.id);
    console.error("tasks_from_template_failed", { taskError });
    return { ok: false, error: "No se pudieron crear las tareas." };
  }

  const taskIdByKey = new Map<string, string>();
  plan.tasks.forEach((t) => {
    const match = (insertedTasks ?? []).find((it) => it.position === t.position);
    if (match) taskIdByKey.set(t.key, match.id);
  });

  const checklistRows = plan.tasks.flatMap((t) =>
    t.checklist.map((label, position) => ({
      task_id: taskIdByKey.get(t.key)!,
      label,
      position,
      done: false,
    })),
  );
  if (checklistRows.length > 0) {
    await session.supabase.from("checklist_items").insert(checklistRows);
  }

  const depRows = plan.dependencies
    .map((d) => ({
      task_id: taskIdByKey.get(d.taskKey),
      depends_on_task_id: taskIdByKey.get(d.dependsOnKey),
    }))
    .filter((d): d is { task_id: string; depends_on_task_id: string } =>
      Boolean(d.task_id && d.depends_on_task_id),
    );
  if (depRows.length > 0) {
    await session.supabase.from("task_dependencies").insert(depRows);
  }

  const firstPhase = (insertedPhases ?? []).find((p) => p.position === 0);
  if (firstPhase) {
    await session.supabase
      .from("projects")
      .update({ current_phase_id: firstPhase.id })
      .eq("id", project.id);
  }

  await logActivity(session, {
    projectId: project.id,
    type: "proyecto_creado",
    summary: `Proyecto "${name}" creado desde la plantilla "${template.name}" (estructura, no datos)`,
  });

  revalidatePath("/panel");
  redirect(`/proyectos/${project.id}`);
}

export async function deleteTemplate(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const id = String(formData.get("id") ?? "");
  if (!id) return { ok: false, error: "Plantilla no válida" };

  const session = await requireSession();
  const { error } = await session.supabase
    .from("templates")
    .delete()
    .eq("id", id)
    .eq("workspace_id", session.workspaceId);

  if (error) return { ok: false, error: "No se pudo borrar la plantilla." };

  revalidatePath("/plantillas");
  return { ok: true, message: "Plantilla borrada" };
}
