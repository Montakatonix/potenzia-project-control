// tests/fixtures.ts
import type { Task } from "../src/lib/domain/types";

let counter = 0;

export function makeTask(overrides: Partial<Task> = {}): Task {
  counter += 1;
  return {
    id: overrides.id ?? `task-${counter}`,
    project_id: "proj-1",
    workspace_id: "ws-1",
    phase_id: null,
    title: `Tarea ${counter}`,
    description: "",
    assignee_id: null,
    verifier_id: null,
    status: "pendiente",
    priority: "media",
    due_date: null,
    weight: 3,
    category: "construccion",
    acceptance_criteria: "",
    blocked_reason: null,
    verified_at: null,
    verified_by: null,
    verification_retired_reason: null,
    position: counter,
    external_url: null,
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
    ...overrides,
  };
}

export function verified(overrides: Partial<Task> = {}): Task {
  return makeTask({
    status: "completada",
    verified_at: "2026-02-01T10:00:00Z",
    verified_by: "person-1",
    ...overrides,
  });
}
