#!/usr/bin/env bash
# Testes ISOLADOS da FASE A SOZINHA (sem B e C), sobre a cópia das propostas reais da Finep.
# Sobe um PostgreSQL local descartável. Nunca toca o banco do ProjetoGO.
set -u
for v in $(env | grep -o '^PG[A-Z_]*'); do unset "$v"; done
AQUI="$(cd "$(dirname "$0")" && pwd)"; RAIZ="$(dirname "$AQUI")"
DIR=/tmp/pgiso_v22a; PORTA=55433
EXEC() { if [ "$(id -u)" = 0 ]; then su -s /bin/bash nobody -c "export PATH=\"$PATH\"; $*"; else bash -c "$*"; fi; }
EXEC "pg_ctl -D $DIR/dados stop -m immediate" >/dev/null 2>&1
rm -rf "$DIR"; mkdir -p "$DIR"; chmod 777 "$DIR"
EXEC "initdb -D $DIR/dados -U postgres -A trust --locale=C -E UTF8" >/dev/null || { echo "initdb falhou"; exit 2; }
EXEC "pg_ctl -D $DIR/dados -o '-p $PORTA -k $DIR -c listen_addresses=' -l $DIR/log -w start" >/dev/null || { cat $DIR/log; exit 2; }
P="psql -X -q -h $DIR -p $PORTA -U postgres -d postgres -v ON_ERROR_STOP=1"
FALHAS=0
etapa() { # nome, esperado(ok|falha), arquivo
  if $P -f "$3" >"$DIR/saida" 2>&1; then r=ok; else r=falha; fi
  if [ "$r" = "$2" ]; then echo "ok    | AMBIENTE $1"; else echo "FALHA | AMBIENTE $1"; tail -8 "$DIR/saida"; FALHAS=$((FALHAS+1)); fi
}
confere() { # nome, sql booleano
  if [ "$($P -Atc "$2" 2>"$DIR/saida")" = t ]; then echo "ok    | AMBIENTE $1"; else echo "FALHA | AMBIENTE $1"; cat "$DIR/saida"; FALHAS=$((FALHAS+1)); fi
}
echo "PostgreSQL de teste: $($P -Atc 'show server_version')"
etapa "espelho do banco de producao criado" ok "$AQUI/00_espelho_producao.sql"
etapa "arnes de teste" ok "$AQUI/01_arnes.sql"
etapa "copia das 22 + 14 propostas reais e 57 legados carregada" ok "$AQUI/05_dados_reais.sql"
etapa "impressao digital ANTES da migracao" ok "$AQUI/06_impressao.sql"
etapa "copia de seguranca previa" ok "$RAIZ/backup_pre_fase_a.sql"
confere "copia de seguranca fora do alcance de visitante, usuario e coletor" "select not has_schema_privilege('anon','oe_backup_pre_fase_a','usage') and not has_schema_privilege('authenticated','oe_backup_pre_fase_a','usage') and not has_schema_privilege('service_role','oe_backup_pre_fase_a','usage')"
etapa "FASE A aplicada" ok "$RAIZ/migracao_v2_2_fase_a.sql"
confere "dados identicos depois da FASE A" "select t.igual_antes()"
etapa "FASE A reaplicada (idempotencia)" ok "$RAIZ/migracao_v2_2_fase_a.sql"
confere "dados identicos depois da reaplicacao" "select t.igual_antes()"
etapa "testes da FASE A executados" ok "$AQUI/07_testes_fase_a.sql"
etapa "reversao aplicada (so a FASE A existia)" ok "$RAIZ/reverter_v2_2.sql"
etapa "reversao reexecutada (idempotencia)" ok "$RAIZ/reverter_v2_2.sql"
etapa "conferencias pos-reversao" ok "$AQUI/08_pos_reversao_fase_a.sql"
etapa "FASE A reaplicada depois da reversao" ok "$RAIZ/migracao_v2_2_fase_a.sql"
confere "dados identicos depois de migrar, reverter e migrar de novo" "select t.igual_antes()"
confere "tabelas novas vazias depois da reaplicacao (backup nao e restaurado sozinho)" "select (select count(*) from oe_elegibilidade) + (select count(*) from oe_elegibilidade_decisao) = 0"
echo "-----"
$P -At -F ' | ' -c "select case when passou then 'ok   ' else 'FALHA' end, lpad(n::text,2,'0'), nome, case when passou then '' else detalhe end from t.resultado order by n"
echo "-----"
$P -At -c "select count(*) filter (where passou) || ' de ' || count(*) || ' testes de comportamento passaram' from t.resultado"
echo "etapas de ambiente com falha: $FALHAS"
RUINS=$($P -Atc "select count(*) from t.resultado where not passou")
EXEC "pg_ctl -D $DIR/dados stop -m fast" >/dev/null 2>&1
[ "$FALHAS" = 0 ] && [ "$RUINS" = 0 ]
