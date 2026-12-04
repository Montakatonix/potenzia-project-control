#!/usr/bin/env bash
# Ejecuta todas las pruebas de esquema contra un Postgres local y cuenta las
# comprobaciones una a una, para que el recuento no dependa de nadie sumando a mano.
# Uso: sudo -u postgres bash supabase/tests/run.sh
set -euo pipefail
DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
DB="${DB:-project_control_test}"
MIGR=(
  "$DIR/../migrations/20260909_0001_init.sql"
  "$DIR/../migrations/20260911_0002_integridad.sql"
  "$DIR/../migrations/20260911_0003_borrados.sql"
)

total=0
declare -a resumen

for suite in 01_schema 02_integridad 04_borrados; do
  dropdb --if-exists "$DB"; createdb "$DB"
  salida=$(psql -v ON_ERROR_STOP=1 -q -d "$DB" \
    -f "$DIR/00_harness.sql" \
    -f "${MIGR[0]}" -f "${MIGR[1]}" -f "${MIGR[2]}" \
    -f "$DIR/$suite.test.sql" 2>&1) || { echo "$salida"; echo "FALLO en $suite"; exit 1; }
  n=$(grep -c 'NOTICE:  OK' <<<"$salida" || true)
  total=$((total + n))
  resumen+=("$suite: $n comprobaciones")
  echo "=== $suite: $n comprobaciones correctas ==="
done

REPS="${REPS:-5}"
bash "$DIR/03_concurrencia.sh" "$REPS"
dropdb --if-exists "$DB"

echo
echo "===================== RESUMEN ====================="
for linea in "${resumen[@]}"; do echo "  $linea"; done
echo "  03_concurrencia: $REPS rondas con dos conexiones simultáneas"
echo "  TOTAL: $total comprobaciones SQL + $REPS rondas de concurrencia"
echo "==================================================="
