// src/components/status-control.tsx
"use client";

import { useActionState, useState } from "react";

import { changeStatus } from "@/app/actions/tasks";
import { TASK_STATUSES, type TaskStatus } from "@/lib/domain/types";
import { TASK_STATUS_LABEL } from "@/lib/domain/labels";
import type { ActionState } from "@/lib/schemas";

const initial: ActionState = { ok: false };

export function StatusControl({
  taskId,
  status,
  blockedReason,
}: {
  taskId: string;
  status: TaskStatus;
  blockedReason: string | null;
}) {
  const [state, formAction, pending] = useActionState(changeStatus, initial);
  const [selected, setSelected] = useState<TaskStatus>(status);

  return (
    <form action={formAction} className="mt-2 space-y-1.5">
      <input type="hidden" name="task_id" value={taskId} />
      <div className="flex gap-1.5">
        <label className="sr-only" htmlFor={`estado-${taskId}`}>
          Estado de la tarea
        </label>
        <select
          id={`estado-${taskId}`}
          name="status"
          value={selected}
          onChange={(event) => setSelected(event.target.value as TaskStatus)}
          className="min-w-0 flex-1 rounded border border-line bg-surface px-1.5 py-1 text-xs"
        >
          {TASK_STATUSES.map((value) => (
            <option key={value} value={value}>
              {TASK_STATUS_LABEL[value]}
            </option>
          ))}
        </select>
        <button
          type="submit"
          disabled={pending || selected === status}
          className="rounded border border-line px-2 py-1 text-xs font-medium disabled:opacity-50"
        >
          {pending ? "…" : "Mover"}
        </button>
      </div>

      {selected === "bloqueada" && (
        <input
          name="blocked_reason"
          defaultValue={blockedReason ?? ""}
          placeholder="Motivo del bloqueo (obligatorio)"
          className="w-full rounded border border-signal-block/50 bg-surface px-1.5 py-1 text-xs"
          required
        />
      )}

      {state.error && (
        <p role="alert" className="text-xs font-medium text-signal-block">
          {state.error}
        </p>
      )}
    </form>
  );
}
