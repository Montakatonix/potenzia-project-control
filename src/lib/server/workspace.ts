// src/lib/server/workspace.ts
import { redirect } from "next/navigation";
import type { SupabaseClient } from "@supabase/supabase-js";

import { createClient } from "@/lib/supabase/server";
import { BUILTIN_TEMPLATES } from "@/lib/domain/builtin-templates";

export type Session = {
  supabase: SupabaseClient;
  userId: string;
  email: string;
  workspaceId: string;
  workspaceName: string;
  selfPersonId: string;
};

/**
 * Devuelve la sesión con su espacio de trabajo.
 *
 * El alta inicial (espacio, ficha propia y plantillas) se delega en la función
 * ensure_workspace: una sola transacción con bloqueo por usuario, de modo que dos
 * peticiones simultáneas del primer acceso no crean duplicados. Un fallo de consulta
 * se propaga como error; nunca se interpreta como "este usuario no tiene espacio".
 */
export async function requireSession(): Promise<Session> {
  const supabase = await createClient();
  const { data: userData, error: userError } = await supabase.auth.getUser();

  if (userError && userError.status !== 401) {
    console.error("auth_get_user_failed", { userError });
    throw new Error("No se pudo comprobar la sesión. Vuelve a intentarlo.");
  }

  const user = userData?.user;
  if (!user) redirect("/acceso");

  const { data, error } = await supabase.rpc("ensure_workspace", {
    p_workspace_name: "Mi espacio",
    p_person_name: user.email?.split("@")[0] ?? "Yo",
    p_email: user.email ?? "",
    p_templates: BUILTIN_TEMPLATES.map((t) => ({
      name: t.name,
      description: t.description,
      data: t.data,
    })),
  });

  if (error) {
    console.error("ensure_workspace_failed", { error, userId: user.id });
    throw new Error(
      "No se pudo preparar tu espacio de trabajo. Comprueba que las migraciones estén aplicadas.",
    );
  }

  const row = Array.isArray(data) ? data[0] : data;
  if (!row?.workspace_id || !row?.person_id) {
    throw new Error("La base de datos no ha devuelto un espacio de trabajo válido.");
  }

  return {
    supabase,
    userId: user.id,
    email: user.email ?? "",
    workspaceId: row.workspace_id as string,
    workspaceName: (row.workspace_name as string) ?? "Mi espacio",
    selfPersonId: row.person_id as string,
  };
}

export async function logActivity(
  session: Pick<Session, "supabase" | "workspaceId">,
  entry: {
    projectId?: string | null;
    taskId?: string | null;
    type: string;
    summary: string;
    meta?: Record<string, unknown>;
  },
) {
  const { error } = await session.supabase.from("activity").insert({
    workspace_id: session.workspaceId,
    project_id: entry.projectId ?? null,
    task_id: entry.taskId ?? null,
    type: entry.type,
    summary: entry.summary,
    meta: entry.meta ?? {},
  });
  if (error) console.error("activity_log_failed", { error, type: entry.type });

  if (entry.projectId) {
    await session.supabase
      .from("projects")
      .update({ last_activity_at: new Date().toISOString() })
      .eq("id", entry.projectId);
  }
}
