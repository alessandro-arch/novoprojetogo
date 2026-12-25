#!/usr/bin/env bash
# PostgREST REAL sobre o PostgreSQL isolado: nenhum endpoint nem token de produção.
set -eu
P="$1"; D="$2"; PORTA=33201
cat > "$D/postgrest.conf" <<CFG
db-uri = "postgresql://authenticator@/postgres?host=$D&port=55433"
db-schemas = "public"
db-anon-role = "anon"
jwt-secret = "somente-teste-isolado-sem-valor-em-producao-2026"
server-host = "127.0.0.1"
server-port = $PORTA
CFG
postgrest "$D/postgrest.conf" >"$D/postgrest.log" 2>&1 & PID=$!
trap 'kill "$PID" 2>/dev/null || true; wait "$PID" 2>/dev/null || true' EXIT
python3 "$(dirname "$0")/11_api.py" "$PORTA" "$D" || { cat "$D/postgrest.log"; exit 1; }
# Remove APENAS as linhas de teste; contrapartida real copiada volta ao estado da cópia por
# manutenção autorizada no PostgreSQL isolado (não pela API).
$P -c "delete from oe_proposta_decisao where extracao_id='00000000-0000-0000-0000-00000000aa01' or campo='contrapartida_estruturada'; delete from oe_elegibilidade_historico where edital_id='00000000-0000-0000-0000-0000000000e4'; delete from oe_elegibilidade_evidencia where elegibilidade_id in (select id from oe_elegibilidade where edital_id='00000000-0000-0000-0000-0000000000e4'); delete from oe_elegibilidade where edital_id='00000000-0000-0000-0000-0000000000e4'; delete from oe_extracao where id in ('00000000-0000-0000-0000-00000000aa01','00000000-0000-0000-0000-00000000aa03'); update oe_extracao set status='pendente',revisado_por=null,revisado_em=null where campo='contrapartida_estruturada' and status<>'pendente'" >/dev/null
