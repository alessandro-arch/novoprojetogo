#!/usr/bin/env bash
# Testa a separação por instituição em um banco descartável.
# Uso: PGHOST=... PGUSER=postgres bash supabase/tests/fomento_isolamento/rodar.sh
set -euo pipefail
cd "$(dirname "$0")"
MIG=../../migrations/20261230150000_fomento_isolamento_por_instituicao.sql
case "${PGHOST:-local}" in *supabase*) echo "Recusado: este teste não roda no Supabase."; exit 1;; esac
BANCO="teste_isolamento_$$"
createdb "$BANCO"; trap 'dropdb --if-exists "$BANCO"' EXIT
sql() { psql -X -q -v ON_ERROR_STOP=1 -o /dev/null -d "$BANCO" "$@"; }
psql -X -q -d postgres -c 'DROP ROLE IF EXISTS anon, authenticated, service_role' 2>/dev/null || { echo "Papéis em uso: use um servidor descartável."; exit 1; }
sql -f 00_ambiente.sql
sql -f 01_antes.sql
sql -f "$MIG"; sql -f "$MIG"           # aplicar duas vezes não pode quebrar
sql -f 02_depois.sql
sql -f reverter.sql; sql -f 01_antes.sql # a reversão volta exatamente ao comportamento anterior
sql -f "$MIG"; sql -f 02_depois.sql
psql -X -At -d "$BANCO" -c "SELECT count(*) || ' verificações passaram' FROM teste.resultado"
