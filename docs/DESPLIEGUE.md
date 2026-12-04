# Despliegue de Project Control

Objetivo: tener una URL HTTPS con inicio de sesión y datos persistentes.

## Requisitos

- Un proyecto de Supabase
- Un hosting para Next.js (Netlify, Vercel u otro compatible)
- Las variables de entorno del proyecto

## Pasos

1. Crear la base de datos en Supabase.
2. Aplicar las migraciones del directorio `supabase/migrations/`.
3. Configurar las variables de entorno en el hosting.
4. Desplegar la aplicación.
5. Configurar las URLs de autenticación en Supabase.
6. Crear una cuenta de prueba y verificar que el flujo de acceso funciona.

## Variables de entorno

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`

Si añades integraciones externas, guarda sus claves solo en el servidor y nunca en el frontend.

## Verificación mínima

- Registro / acceso
- Persistencia de proyectos y tareas
- RLS activa
- Recarga de página sin pérdida de datos

## Notas

Adapta este documento a tu propio hosting y a tu propio entorno de Supabase.
