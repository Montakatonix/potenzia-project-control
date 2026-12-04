// src/app/acceso/actions.ts
"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";

import { headers } from "next/headers";

import { createClient } from "@/lib/supabase/server";
import { credentialsSchema, type ActionState } from "@/lib/schemas";

function readCredentials(formData: FormData) {
  return credentialsSchema.safeParse({
    email: String(formData.get("email") ?? ""),
    password: String(formData.get("password") ?? ""),
  });
}

export async function signIn(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = readCredentials(formData);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);

  if (error) {
    return { ok: false, error: "Correo o contraseña incorrectos." };
  }

  revalidatePath("/", "layout");
  redirect("/panel");
}

export async function signUp(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = readCredentials(formData);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };

  const supabase = await createClient();

  // La URL pública se deduce de la petición: sirve igual en local y en Vercel.
  const headerList = await headers();
  const host = headerList.get("x-forwarded-host") ?? headerList.get("host");
  const proto = headerList.get("x-forwarded-proto") ?? "http";
  const origin = process.env.NEXT_PUBLIC_SITE_URL ?? (host ? `${proto}://${host}` : "");

  const { data, error } = await supabase.auth.signUp({
    ...parsed.data,
    options: origin ? { emailRedirectTo: `${origin}/auth/callback` } : undefined,
  });

  if (error) {
    return { ok: false, error: error.message };
  }

  if (!data.session) {
    return {
      ok: true,
      message: "Cuenta creada. Confirma el correo desde el enlace que te ha llegado y vuelve a entrar.",
    };
  }

  revalidatePath("/", "layout");
  redirect("/panel");
}

export async function signOut(): Promise<void> {
  const supabase = await createClient();
  await supabase.auth.signOut();
  revalidatePath("/", "layout");
  redirect("/acceso");
}
