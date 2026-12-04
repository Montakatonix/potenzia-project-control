// src/app/(app)/layout.tsx
import Link from "next/link";

import { requireSession } from "@/lib/server/workspace";
import { signOut } from "@/app/acceso/actions";

export const dynamic = "force-dynamic";

const NAV = [
  { href: "/panel", label: "Panel", hint: "Todos los proyectos" },
  { href: "/mi-trabajo", label: "Lo que me toca", hint: "Mis tareas de todos los proyectos" },
  { href: "/plantillas", label: "Plantillas", hint: "Estructuras reutilizables" },
  { href: "/responsables", label: "Responsables", hint: "Personas y agentes" },
];

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const session = await requireSession();

  return (
    <div className="min-h-screen md:flex">
      <aside className="border-b border-line bg-surface md:min-h-screen md:w-60 md:shrink-0 md:border-b-0 md:border-r">
        <div className="px-4 py-4">
          <Link href="/panel" className="text-base font-semibold tracking-tight">
            Project Control
          </Link>
          <p className="mt-0.5 truncate text-xs text-ink-soft">{session.email}</p>
        </div>

        <nav className="flex gap-1 overflow-x-auto px-2 pb-3 md:flex-col md:overflow-visible">
          {NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="shrink-0 rounded px-2 py-1.5 text-sm font-medium text-ink hover:bg-paper md:shrink"
            >
              {item.label}
              <span className="hidden text-xs font-normal text-ink-soft md:block">{item.hint}</span>
            </Link>
          ))}
        </nav>

        <div className="px-4 pb-4 md:absolute md:bottom-0 md:w-60">
          <Link
            href="/proyectos/nuevo"
            className="block rounded border border-ink bg-ink px-3 py-1.5 text-center text-sm font-medium text-paper"
          >
            Nuevo proyecto
          </Link>
          <form action={signOut} className="mt-2">
            <button type="submit" className="text-xs text-ink-soft underline">
              Cerrar sesión
            </button>
          </form>
        </div>
      </aside>

      <main className="min-w-0 flex-1 px-4 py-6 md:px-8">{children}</main>
    </div>
  );
}
