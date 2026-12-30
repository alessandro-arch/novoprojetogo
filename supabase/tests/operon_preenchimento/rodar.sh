#!/usr/bin/env bash
# Testa a tabela do preenchimento automático em um banco descartável.
# Uso: PGHOST=... PGUSER=postgres bash supabase/tests/operon_preenchimento/rodar.sh
set -euo pipefail
cd "$(dirname "$0")"
MIG=../../migrations/20261230200000_operon_preenchimento.sql
case "${PGHOST:-local}" in *supabase*) echo "Recusado: este teste não roda no Supabase."; exit 1;; esac
BANCO="teste_preench_$$"
createdb "$BANCO"; trap 'dropdb --if-exists "$BANCO"' EXIT
sql() { psql -X -q -v ON_ERROR_STOP=1 -o /dev/null -d "$BANCO" "$@"; }
sql -f "$MIG"                  # sem o Operon, não faz nada e não falha
sql -f 00_ambiente.sql
sql -f "$MIG"; sql -f "$MIG"
sql -f 01_conferir.sql
echo "preenchimento: verificações passaram"
