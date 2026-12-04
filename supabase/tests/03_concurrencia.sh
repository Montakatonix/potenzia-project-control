#!/usr/bin/env bash
# supabase/tests/03_concurrencia.sh
# Punto 1: dos importaciones simultáneas del mismo lote no pueden duplicar
# ni elementos externos ni tareas internas.
#
# Uso: sudo -u postgres bash 03_concurrencia.sh [repeticiones]

set -euo pipefail

DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
DB="pc_concurrencia"
REPS="${1:-5}"
UID_ANA="11111111-1111-1111-1111-111111111111"
PROJECT="a2000000-0000-0000-0000-000000000001"

LOTE='[
  {"external_id":"acme/tienda#42","external_type":"issue","external_state":"open","external_url":"https://github.com/acme/tienda/issues/42","title":"Arreglar checkout","raw":{}},
  {"external_id":"acme/tienda#43","external_type":"pull_request","external_state":"closed","external_url":"https://github.com/acme/tienda/pull/43","title":"Refactor pagos","raw":{}},
  {"external_id":"acme/tienda#44","external_type":"issue","external_state":"open","external_url":"https://github.com/acme/tienda/issues/44","title":"Añadir envíos","raw":{}}
]'

fallos=0

for i in $(seq 1 "$REPS"); do
  dropdb --if-exists "$DB"
  createdb "$DB"
  psql -v ON_ERROR_STOP=1 -q -d "$DB" \
    -f "$DIR/00_harness.sql" \
    -f "$DIR/../migrations/20260909_0001_init.sql" \
    -f "$DIR/../migrations/20260911_0002_integridad.sql" \
    -f "$DIR/../migrations/20260911_0003_borrados.sql" >/dev/null

  psql -v ON_ERROR_STOP=1 -q -d "$DB" >/dev/null <<SQL
insert into auth.users (id, email) values ('$UID_ANA', 'ana@example.com');
do \$r\$ begin
  if not exists (select 1 from pg_roles where rolname = 'app_user') then create role app_user login; end if;
end \$r\$;
grant usage on schema public to app_user;
grant select, insert, update, delete on all tables in schema public to app_user;
grant execute on all functions in schema public to app_user;
set role app_user;
set test.user_id = '$UID_ANA';
insert into public.workspaces (id, owner_id, name)
  values ('a0000000-0000-0000-0000-000000000001', '$UID_ANA', 'Ana');
insert into public.projects (id, workspace_id, name)
  values ('$PROJECT', 'a0000000-0000-0000-0000-000000000001', 'Tienda');
SQL

  # Dos sesiones arrancan a la vez; el pg_sleep las sincroniza dentro de la transacción.
  for sesion in 1 2; do
    psql -q -d "$DB" >/dev/null 2>&1 <<SQL &
set role app_user;
set test.user_id = '$UID_ANA';
begin;
select pg_sleep(0.4);
select public.import_external_items('$PROJECT', 'github', '$LOTE'::jsonb, true);
commit;
SQL
  done
  wait

  read -r elementos tareas < <(psql -tAq -d "$DB" -c "
    select
      (select count(*) from public.external_items where project_id = '$PROJECT'),
      (select count(*) from public.tasks where project_id = '$PROJECT');" | tr '|' ' ')

  huerfanas=$(psql -tAq -d "$DB" -c "
    select count(*) from public.tasks t
    where t.project_id = '$PROJECT'
      and not exists (select 1 from public.external_items e where e.task_id = t.id);")

  if [ "$elementos" = "3" ] && [ "$tareas" = "3" ] && [ "$huerfanas" = "0" ]; then
    echo "OK  intento $i: 3 elementos, 3 tareas, 0 huérfanas"
  else
    echo "FALLO intento $i: $elementos elementos, $tareas tareas, $huerfanas huérfanas (esperado 3/3/0)"
    fallos=$((fallos + 1))
  fi
done

dropdb --if-exists "$DB"

if [ "$fallos" -gt 0 ]; then
  echo "=== $fallos de $REPS intentos han fallado ==="
  exit 1
fi
echo "=== Concurrencia: $REPS de $REPS intentos correctos ==="
