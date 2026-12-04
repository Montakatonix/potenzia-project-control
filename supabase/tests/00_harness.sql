-- supabase/tests/00_harness.sql
-- Sustituto local de lo que aporta Supabase (esquema auth y auth.uid()).
-- Solo para pruebas: no forma parte de las migraciones.

create schema if not exists auth;

create table if not exists auth.users (
  id uuid primary key default gen_random_uuid(),
  email text unique
);

-- En Supabase auth.uid() lee el JWT. Aquí lee un ajuste de sesión.
create or replace function auth.uid()
returns uuid language sql stable as $$
  select nullif(current_setting('test.user_id', true), '')::uuid;
$$;
