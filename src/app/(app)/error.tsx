// src/app/(app)/error.tsx
"use client";

import Link from "next/link";

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="mx-auto max-w-lg rounded-panel border border-line bg-surface px-5 py-8">
      <h1 className="text-lg font-semibold">No se ha podido cargar esta pantalla</h1>
      <p className="mt-2 text-sm text-ink-soft">
        {error.message || "Ha fallado la conexión con la base de datos."}
      </p>
      <div className="mt-4 flex gap-3">
        <button
          type="button"
          onClick={reset}
          className="rounded border border-ink bg-ink px-3 py-1.5 text-sm font-medium text-paper"
        >
          Reintentar
        </button>
        <Link href="/panel" className="rounded border border-line px-3 py-1.5 text-sm font-medium">
          Ir al panel
        </Link>
      </div>
    </div>
  );
}
