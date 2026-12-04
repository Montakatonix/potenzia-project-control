// src/app/not-found.tsx
import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto max-w-lg px-6 py-16">
      <h1 className="text-lg font-semibold">Esto no existe</h1>
      <p className="mt-2 text-sm text-ink-soft">
        El proyecto o la tarea que buscas se ha borrado o pertenece a otro espacio de trabajo.
      </p>
      <Link href="/panel" className="mt-4 inline-block underline">
        Volver al panel
      </Link>
    </main>
  );
}
