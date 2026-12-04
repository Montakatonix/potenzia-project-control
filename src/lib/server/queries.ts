// src/lib/server/queries.ts
import type { Session } from "./workspace";
import type {
  ActivityEntry,
  ChecklistItem,
  Dependency,
  Evidence,
  ExternalItem,
  Integration,
  Person,
  Phase,
  Project,
  Task,
} from "@/lib/domain/types";

export type WorkspaceSnapshot = {
  projects: Project[];
  tasks: Task[];
  people: Person[];
  phases: Phase[];
  dependencies: Dependency[];
  activity: ActivityEntry[];
};

/** Todo lo que necesita el panel y la vista "Lo que me toca" en una sola carga. */
export async function loadWorkspace(
  session: Session,
  options: { includeArchived?: boolean } = {},
): Promise<WorkspaceSnapshot> {
  const { supabase, workspaceId } = session;

  let projectQuery = supabase
    .from("projects")
    .select("*")
    .eq("workspace_id", workspaceId)
    .order("last_activity_at", { ascending: false });

  if (!options.includeArchived) projectQuery = projectQuery.is("archived_at", null);

  const [{ data: projects }, { data: people }, { data: activity }] = await Promise.all([
    projectQuery,
    supabase.from("people").select("*").eq("workspace_id", workspaceId).order("name"),
    supabase
      .from("activity")
      .select("*")
      .eq("workspace_id", workspaceId)
      .order("created_at", { ascending: false })
      .limit(30),
  ]);

  const projectIds = (projects ?? []).map((p) => p.id);
  if (projectIds.length === 0) {
    return {
      projects: (projects ?? []) as Project[],
      tasks: [],
      people: (people ?? []) as Person[],
      phases: [],
      dependencies: [],
      activity: (activity ?? []) as ActivityEntry[],
    };
  }

  const [{ data: tasks }, { data: phases }] = await Promise.all([
    supabase.from("tasks").select("*").in("project_id", projectIds),
    supabase.from("phases").select("*").in("project_id", projectIds).order("position"),
  ]);

  const taskIds = (tasks ?? []).map((t) => t.id);
  const { data: dependencies } = taskIds.length
    ? await supabase
        .from("task_dependencies")
        .select("task_id, depends_on_task_id")
        .in("task_id", taskIds)
    : { data: [] as Dependency[] };

  return {
    projects: (projects ?? []) as Project[],
    tasks: (tasks ?? []) as Task[],
    people: (people ?? []) as Person[],
    phases: (phases ?? []) as Phase[],
    dependencies: (dependencies ?? []) as Dependency[],
    activity: (activity ?? []) as ActivityEntry[],
  };
}

export type ProjectDetail = {
  project: Project;
  phases: Phase[];
  tasks: Task[];
  people: Person[];
  dependencies: Dependency[];
  activity: ActivityEntry[];
  integrations: Integration[];
  externalItems: ExternalItem[];
};

export async function loadProject(
  session: Session,
  projectId: string,
): Promise<ProjectDetail | null> {
  const { supabase, workspaceId } = session;

  const { data: project } = await supabase
    .from("projects")
    .select("*")
    .eq("id", projectId)
    .eq("workspace_id", workspaceId)
    .maybeSingle();

  if (!project) return null;

  const [
    { data: phases },
    { data: tasks },
    { data: people },
    { data: activity },
    { data: integrations },
    { data: externalItems },
  ] = await Promise.all([
    supabase.from("phases").select("*").eq("project_id", projectId).order("position"),
    supabase.from("tasks").select("*").eq("project_id", projectId).order("position"),
    supabase.from("people").select("*").eq("workspace_id", workspaceId).order("name"),
    supabase
      .from("activity")
      .select("*")
      .eq("project_id", projectId)
      .order("created_at", { ascending: false })
      .limit(40),
    supabase.from("integrations").select("*").eq("project_id", projectId),
    supabase
      .from("external_items")
      .select("*")
      .eq("project_id", projectId)
      .order("synced_at", { ascending: false }),
  ]);

  const taskIds = (tasks ?? []).map((t) => t.id);
  const { data: dependencies } = taskIds.length
    ? await supabase
        .from("task_dependencies")
        .select("task_id, depends_on_task_id")
        .in("task_id", taskIds)
    : { data: [] as Dependency[] };

  return {
    project: project as Project,
    phases: (phases ?? []) as Phase[],
    tasks: (tasks ?? []) as Task[],
    people: (people ?? []) as Person[],
    dependencies: (dependencies ?? []) as Dependency[],
    activity: (activity ?? []) as ActivityEntry[],
    integrations: (integrations ?? []) as Integration[],
    externalItems: (externalItems ?? []) as ExternalItem[],
  };
}

export type TaskDetail = {
  task: Task;
  project: Project;
  phases: Phase[];
  people: Person[];
  checklist: ChecklistItem[];
  evidence: Evidence[];
  dependencies: Dependency[];
  projectTasks: Task[];
};

export async function loadTask(session: Session, taskId: string): Promise<TaskDetail | null> {
  const { supabase, workspaceId } = session;

  const { data: task } = await supabase.from("tasks").select("*").eq("id", taskId).maybeSingle();
  if (!task) return null;

  const { data: project } = await supabase
    .from("projects")
    .select("*")
    .eq("id", task.project_id)
    .eq("workspace_id", workspaceId)
    .maybeSingle();
  if (!project) return null;

  const [
    { data: phases },
    { data: people },
    { data: checklist },
    { data: evidence },
    { data: projectTasks },
  ] = await Promise.all([
    supabase.from("phases").select("*").eq("project_id", task.project_id).order("position"),
    supabase.from("people").select("*").eq("workspace_id", workspaceId).order("name"),
    supabase.from("checklist_items").select("*").eq("task_id", taskId).order("position"),
    supabase
      .from("evidence")
      .select("*")
      .eq("task_id", taskId)
      .order("created_at", { ascending: false }),
    supabase.from("tasks").select("*").eq("project_id", task.project_id).order("position"),
  ]);

  const taskIds = (projectTasks ?? []).map((t) => t.id);
  const { data: dependencies } = taskIds.length
    ? await supabase
        .from("task_dependencies")
        .select("task_id, depends_on_task_id")
        .in("task_id", taskIds)
    : { data: [] as Dependency[] };

  return {
    task: task as Task,
    project: project as Project,
    phases: (phases ?? []) as Phase[],
    people: (people ?? []) as Person[],
    checklist: (checklist ?? []) as ChecklistItem[],
    evidence: (evidence ?? []) as Evidence[],
    dependencies: (dependencies ?? []) as Dependency[],
    projectTasks: (projectTasks ?? []) as Task[],
  };
}
