// src/components/action-form.tsx
"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";

import type { ActionState } from "@/lib/schemas";
import { buttonClass, secondaryButtonClass } from "./ui";

const initial: ActionState = { ok: false };

function Submit({
  label,
  pendingLabel,
  variant = "primary",
  confirm,
}: {
  label: string;
  pendingLabel?: string;
  variant?: "primary" | "secondary" | "danger";
  confirm?: string;
}) {
  const { pending } = useFormStatus();
  const className =
    variant === "primary"
      ? buttonClass
      : variant === "danger"
        ? "inline-flex items-center justify-center rounded border border-signal-block px-3 py-1.5 text-sm font-medium text-signal-block disabled:opacity-60"
        : secondaryButtonClass;

  return (
    <button
      type="submit"
      className={className}
      disabled={pending}
      onClick={(event) => {
        if (confirm && !window.confirm(confirm)) event.preventDefault();
      }}
    >
      {pending ? (pendingLabel ?? "Guardando…") : label}
    </button>
  );
}

export function ActionForm({
  action,
  submitLabel,
  pendingLabel,
  variant,
  confirm,
  children,
  className = "space-y-3",
  footer,
}: {
  action: (state: ActionState, formData: FormData) => Promise<ActionState>;
  submitLabel: string;
  pendingLabel?: string;
  variant?: "primary" | "secondary" | "danger";
  confirm?: string;
  children?: React.ReactNode;
  className?: string;
  footer?: React.ReactNode;
}) {
  const [state, formAction] = useActionState(action, initial);

  return (
    <form action={formAction} className={className}>
      {children}
      <div className="flex flex-wrap items-center gap-3">
        <Submit label={submitLabel} pendingLabel={pendingLabel} variant={variant} confirm={confirm} />
        {footer}
        {state.error && (
          <p role="alert" className="text-sm font-medium text-signal-block">
            {state.error}
          </p>
        )}
        {state.ok && state.message && (
          <p role="status" className="text-sm text-signal-build">
            {state.message}
          </p>
        )}
      </div>
    </form>
  );
}
