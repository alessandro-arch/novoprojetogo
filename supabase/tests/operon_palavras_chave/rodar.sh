#!/usr/bin/env bash
# Testa a criação e o preenchimento das palavras-chave em um banco descartável.
# Uso: PGHOST=... PGUSER=postgres bash supabase/tests/operon_palavras_chave/rodar.sh
set -euo pipefail
cd "$(dirname "$0")"
MIG=../../migrations/20261230190000_operon_palavras_chave.sql
case "${PGHOST:-local}" in *supabase*) echo "Recusado: este teste não roda no Supabase."; exit 1;; esac
BANCO="teste_palavras_$$"
createdb "$BANCO"; trap 'dropdb --if-exists "$BANCO"' EXIT
sql() { psql -X -q -v ON_ERROR_STOP=1 -o /dev/null -d "$BANCO" "$@"; }
sql -f "$MIG"                  # sem a tabela, não faz nada e não falha
sql -f 00_ambiente.sql
sql -f "$MIG"; sql -f 01_conferir.sql
sql -c "UPDATE public.oe_edital SET palavras_chave = ARRAY['ajuste do curador'] WHERE id = '07db93f4-a8ea-45bc-a7e3-827b4f373f8e'"
sql -f "$MIG"                  # repetir não apaga o ajuste do curador
sql -f 02_repeticao.sql
echo "palavras-chave: verificações passaram"
