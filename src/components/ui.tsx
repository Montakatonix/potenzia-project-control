// src/components/ui.tsx
import Link from "next/link";

import { formatPercent, type ProgressResult } from "@/lib/domain/progress";

export function Panel({
  title,
  description,
  action,
  children,
}: {
  title?: string;
  description?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-panel border border-line bg-surface">
      {(title || action) && (
        <header className="flex flex-wrap items-start justify-between gap-3 border-b border-line px-4 py-3">
          <div>
            {title && <h2 className="text-sm font-semibold text-ink">{title}</h2>}
            {description && <p className="mt-0.5 text-sm text-ink-soft">{description}</p>}
          </div>
          {action}
        </header>
      )}
      <div className="p-4">{children}</div>
    </section>
  );
}

export function Badge({ tone, children }: { tone: string; children: React.ReactNode }) {
  return (
    <span className={`inline-flex items-center rounded border px-2 py-0.5 text-xs font-medium ${tone}`}>
      {children}
    </span>
  );
}

/**
 * Barra de progreso con texto. Si no hay tareas, no dibuja barra: dice "Sin tareas".
 */
export function ProgressBar({
  label,
  result,
  tone = "bg-signal-build",
}: {
  label: string;
  result: ProgressResult;
  tone?: string;
}) {
  const value = result.percent;
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2 text-xs">
        <span className="text-ink-soft">{label}</span>
        <span className="font-semibold tabular-nums text-ink">{formatPercent(result)}</span>
      </div>
      <div
        className="mt-1 h-2 w-full overflow-hidden rounded-full bg-paper"
        role="progressbar"
        aria-label={label}
        aria-valuenow={value ?? undefined}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuetext={value === null ? "Sin tareas" : `${value} por ciento`}
      >
        {value !== null && (
          <div className={`h-full ${tone}`} style={{ width: `${Math.max(value, 1)}%` }} />
        )}
      </div>
      {result.awaitingVerificationWeight > 0 && (
        <p className="mt-1 text-xs text-ink-soft">
          {result.awaitingVerificationWeight} de peso esperan verificación y no cuentan todavía.
        </p>
      )}
    </div>
  );
}

export function EmptyState({
  title,
  hint,
  actionLabel,
  actionHref,
}: {
  title: string;
  hint: string;
  actionLabel?: string;
  actionHref?: string;
}) {
  return (
    <div className="rounded-panel border border-dashed border-line bg-surface px-5 py-8 text-center">
      <p className="text-sm font-semibold text-ink">{title}</p>
      <p className="mx-auto mt-1 max-w-md text-sm text-ink-soft">{hint}</p>
      {actionLabel && actionHref && (
        <Link
          href={actionHref}
          className="mt-4 inline-block rounded border border-ink bg-ink px-3 py-1.5 text-sm font-medium text-paper"
        >
          {actionLabel}
        </Link>
      )}
    </div>
  );
}

export function Metric({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-panel border border-line bg-surface px-4 py-3">
      <p className="text-xs text-ink-soft">{label}</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums text-ink">{value}</p>
      {hint && <p className="mt-0.5 text-xs text-ink-soft">{hint}</p>}
    </div>
  );
}

export function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block font-medium text-ink">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-ink-soft">{hint}</span>}
    </label>
  );
}

export const inputClass =
  "w-full rounded border border-line bg-surface px-2.5 py-1.5 text-sm text-ink placeholder:text-ink-soft/70";

export const buttonClass =
  "inline-flex items-center justify-center rounded border border-ink bg-ink px-3 py-1.5 text-sm font-medium text-paper disabled:opacity-60";

export const secondaryButtonClass =
  "inline-flex items-center justify-center rounded border border-line bg-surface px-3 py-1.5 text-sm font-medium text-ink disabled:opacity-60";
