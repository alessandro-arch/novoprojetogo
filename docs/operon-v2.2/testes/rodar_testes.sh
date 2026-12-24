#!/usr/bin/env bash
# Testes ISOLADOS da migração v2.2. Sobe um PostgreSQL local descartável.
# Nunca toca o banco do ProjetoGO: host é um socket em /tmp e as variáveis PG* são limpas.
set -u
for v in $(env | grep -o '^PG[A-Z_]*'); do unset "$v"; done
AQUI="$(cd "$(dirname "$0")" && pwd)"; RAIZ="$(dirname "$AQUI")"
DIR=/tmp/pgiso_v22; PORTA=55432
EXEC() { if [ "$(id -u)" = 0 ]; then su -s /bin/bash nobody -c "export PATH=\"$PATH\"; $*"; else bash -c "$*"; fi; }
EXEC "pg_ctl -D $DIR/dados stop -m immediate" >/dev/null 2>&1
rm -rf "$DIR"; mkdir -p "$DIR"; chmod 777 "$DIR"
EXEC "initdb -D $DIR/dados -U postgres -A trust --locale=C -E UTF8" >/dev/null || { echo "initdb falhou"; exit 2; }
EXEC "pg_ctl -D $DIR/dados -o '-p $PORTA -k $DIR -c listen_addresses=' -l $DIR/log -w start" >/dev/null || { cat $DIR/log; exit 2; }
P="psql -X -q -h $DIR -p $PORTA -U postgres -d postgres -v ON_ERROR_STOP=1"
etapa() { # nome, esperado(ok|falha), arquivo
  if $P -f "$3" >"$DIR/saida" 2>&1; then r=ok; else r=falha; fi
  if [ "$r" = "$2" ]; then echo "ok    | AMBIENTE $1"; else echo "FALHA | AMBIENTE $1"; tail -5 "$DIR/saida"; FALHAS=$((FALHAS+1)); fi
}
FALHAS=0
echo "PostgreSQL de teste: $($P -Atc 'show server_version')"
etapa "espelho do banco de producao criado" ok "$AQUI/00_espelho_producao.sql"
etapa "arnes de teste" ok "$AQUI/01_arnes.sql"
etapa "copia de seguranca previa conferida" ok "$RAIZ/backup_pre_fase_a.sql"
etapa "FASE A aplicada" ok "$RAIZ/migracao_v2_2_fase_a.sql"
etapa "FASE A reexecutada (idempotencia)" ok "$RAIZ/migracao_v2_2_fase_a.sql"
etapa "FASE B aplicada" ok "$RAIZ/migracao_v2_2_fase_b_bloqueio_publicacao.sql"
etapa "FASE B reexecutada (idempotencia)" ok "$RAIZ/migracao_v2_2_fase_b_bloqueio_publicacao.sql"
etapa "FASE C aplicada" ok "$RAIZ/migracao_v2_2_fase_c_coletor.sql"
etapa "FASE C reexecutada (idempotencia)" ok "$RAIZ/migracao_v2_2_fase_c_coletor.sql"
etapa "testes de comportamento executados" ok "$AQUI/02_testes.sql"
etapa "R1 reversao PARA quando ha linhas de etapa em oe_rodada" falha "$RAIZ/reverter_v2_2.sql"
$P -c "delete from oe_rodada where rodada_id is not null" >/dev/null   # destino das etapas decidido (dado de teste)
etapa "reversao aplicada" ok "$RAIZ/reverter_v2_2.sql"
etapa "reversao reexecutada (idempotencia)" ok "$RAIZ/reverter_v2_2.sql"
etapa "conferencias pos-reversao" ok "$AQUI/03_pos_reversao.sql"
etapa "nova copia de seguranca conferida" ok "$RAIZ/backup_pre_fase_a.sql"
etapa "FASE A reaplicada depois da reversao" ok "$RAIZ/migracao_v2_2_fase_a.sql"
etapa "FASE B reaplicada" ok "$RAIZ/migracao_v2_2_fase_b_bloqueio_publicacao.sql"
etapa "FASE C reaplicada" ok "$RAIZ/migracao_v2_2_fase_c_coletor.sql"
echo "-----"
$P -At -F ' | ' -c "select case when passou then 'ok   ' else 'FALHA' end, lpad(n::text,2,'0'), nome, case when passou then '' else detalhe end from t.resultado order by n"
echo "-----"
$P -At -c "select count(*) filter (where passou) || ' de ' || count(*) || ' testes de comportamento passaram' from t.resultado"
echo "etapas de ambiente com falha: $FALHAS"
RUINS=$($P -Atc "select count(*) from t.resultado where not passou")
EXEC "pg_ctl -D $DIR/dados stop -m fast" >/dev/null 2>&1
[ "$FALHAS" = 0 ] && [ "$RUINS" = 0 ]
