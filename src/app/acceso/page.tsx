// src/app/acceso/page.tsx
import { redirect } from "next/navigation";

import { createClient } from "@/lib/supabase/server";
import { supabaseConfigured } from "@/lib/env";
import { ActionForm } from "@/components/action-form";
import { Field, inputClass } from "@/components/ui";

import { signIn, signUp } from "./actions";

export const dynamic = "force-dynamic";

const ERRORES: Record<string, string> = {
  enlace_invalido: "El enlace no es válido. Pide uno nuevo desde esta pantalla.",
  enlace_caducado: "El enlace ha caducado o ya se ha usado. Vuelve a entrar con tu contraseña.",
};

export default async function AccesoPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error: errorCode } = await searchParams;
  const errorMessage = errorCode ? ERRORES[errorCode] : null;
  if (!supabaseConfigured()) {
    return (
      <main className="mx-auto max-w-lg px-6 py-16">
        <h1 className="text-xl font-semibold">Falta configurar Supabase</h1>
        <p className="mt-2 text-sm text-ink-soft">
          Copia <code>.env.example</code> a <code>.env.local</code> y rellena
          <code> NEXT_PUBLIC_SUPABASE_URL</code> y <code> NEXT_PUBLIC_SUPABASE_ANON_KEY</code>.
          Después reinicia el servidor.
        </p>
      </main>
    );
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (user) redirect("/panel");

  return (
    <main className="mx-auto flex min-h-screen max-w-lg flex-col justify-center px-6 py-16">
      <h1 className="text-2xl font-semibold tracking-tight">Project Control</h1>
      <p className="mt-1 text-sm text-ink-soft">
        Tus proyectos, su fase, quién tiene cada tarea y qué falta para lanzar.
      </p>

      {errorMessage && (
        <p role="alert" className="mt-6 rounded border border-signal-block/40 bg-signal-block/10 px-3 py-2 text-sm text-signal-block">
          {errorMessage}
        </p>
      )}

      <div className="mt-8 rounded-panel border border-line bg-surface p-5">
        <h2 className="text-sm font-semibold">Entrar</h2>
        <ActionForm action={signIn} submitLabel="Entrar" pendingLabel="Entrando…" className="mt-3 space-y-3">
          <Field label="Correo">
            <input className={inputClass} type="email" name="email" autoComplete="email" required />
          </Field>
          <Field label="Contraseña">
            <input
              className={inputClass}
              type="password"
              name="password"
              autoComplete="current-password"
              required
              minLength={8}
            />
          </Field>
        </ActionForm>
      </div>

      <div className="mt-4 rounded-panel border border-line bg-surface p-5">
        <h2 className="text-sm font-semibold">Crear cuenta</h2>
        <p className="mt-1 text-sm text-ink-soft">
          Se crea tu espacio de trabajo con las plantillas iniciales. Nadie más ve tus datos.
        </p>
        <ActionForm
          action={signUp}
          submitLabel="Crear cuenta"
          pendingLabel="Creando…"
          variant="secondary"
          className="mt-3 space-y-3"
        >
          <Field label="Correo">
            <input className={inputClass} type="email" name="email" autoComplete="email" required />
          </Field>
          <Field label="Contraseña" hint="Mínimo 8 caracteres.">
            <input
              className={inputClass}
              type="password"
              name="password"
              autoComplete="new-password"
              required
              minLength={8}
            />
          </Field>
        </ActionForm>
      </div>
    </main>
  );
}
