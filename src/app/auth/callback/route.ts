// src/app/auth/callback/route.ts
// Supabase envía aquí el enlace de confirmación de correo y el de recuperación.
// Sin esta ruta, confirmar la cuenta desde el correo deja al usuario fuera.
import { NextResponse, type NextRequest } from "next/server";

import { createClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get("code");
  const next = searchParams.get("siguiente") ?? "/panel";

  // Detrás del proxy de Vercel, el origen real viene en las cabeceras.
  const forwardedHost = request.headers.get("x-forwarded-host");
  const forwardedProto = request.headers.get("x-forwarded-proto") ?? "https";
  const base = forwardedHost ? `${forwardedProto}://${forwardedHost}` : origin;

  if (!code) {
    return NextResponse.redirect(`${base}/acceso?error=enlace_invalido`);
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.exchangeCodeForSession(code);

  if (error) {
    console.error("auth_callback_failed", { error });
    return NextResponse.redirect(`${base}/acceso?error=enlace_caducado`);
  }

  return NextResponse.redirect(`${base}${next.startsWith("/") ? next : "/panel"}`);
}
