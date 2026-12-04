// src/app/(app)/loading.tsx
export default function Loading() {
  return (
    <div className="space-y-3" aria-busy="true" aria-live="polite">
      <p className="text-sm text-ink-soft">Cargando…</p>
      <div className="h-24 rounded-panel border border-line bg-surface" />
      <div className="h-40 rounded-panel border border-line bg-surface" />
    </div>
  );
}
