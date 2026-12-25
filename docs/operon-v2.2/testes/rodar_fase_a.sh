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
etapa "FASE A recusada sem copia de seguranca previa" falha "$RAIZ/migracao_v2_2_fase_a.sql"
confere "recusa nao deixou nada para tras" "select to_regclass('public.oe_elegibilidade') is null and (select count(*) from pg_trigger where not tgisinternal and tgrelid='public.oe_extracao'::regclass) = 0"
etapa "copia de seguranca previa conferida" ok "$RAIZ/backup_pre_fase_a.sql"
etapa "segunda copia imediata, sem colisao nem sobrescrita" ok "$RAIZ/backup_pre_fase_a.sql"
confere "copia de seguranca fora do alcance de visitante, usuario e coletor" "select not has_schema_privilege('anon','oe_backup_pre_fase_a','usage') and not has_schema_privilege('authenticated','oe_backup_pre_fase_a','usage') and not has_schema_privilege('service_role','oe_backup_pre_fase_a','usage')"
confere "manifesto: seis tabelas copiadas e conferidas" "select count(*) = 12 and count(distinct conjunto) = 2 and bool_and(conferido) from oe_backup_pre_fase_a.manifesto"
# escrita entre a copia e a migracao (coleta nao suspensa): a migracao tem de desistir
$P -c "insert into oe_extracao (id, edital_id, campo, valor, confianca) values ('00000000-0000-0000-0000-00000000fa11','00000000-0000-0000-0000-0000000000e1','objetivo','escrita fora de hora','baixa')" >/dev/null
etapa "FASE A recusada quando ha escrita depois da copia (coleta nao suspensa)" falha "$RAIZ/migracao_v2_2_fase_a.sql"
$P -c "delete from oe_extracao where id = '00000000-0000-0000-0000-00000000fa11'" >/dev/null
# escrita em andamento durante a migracao: a migracao desiste em 5 s, sem alterar nada
( $P -c "begin; update oe_edital set titulo = titulo where id = '00000000-0000-0000-0000-0000000000e1'; select pg_sleep(8); rollback" >/dev/null 2>&1 & ) ; sleep 1
etapa "FASE A desiste quando ha escrita em andamento (trava de 5 s)" falha "$RAIZ/migracao_v2_2_fase_a.sql"
sleep 8
confere "desistencia nao deixou nada para tras" "select to_regclass('public.oe_elegibilidade') is null"
etapa "FASE A aplicada" ok "$RAIZ/migracao_v2_2_fase_a.sql"
confere "dados identicos depois da FASE A" "select t.igual_antes()"
etapa "FASE A reaplicada (idempotencia)" ok "$RAIZ/migracao_v2_2_fase_a.sql"
confere "dados identicos depois da reaplicacao" "select t.igual_antes()"
etapa "testes da FASE A executados" ok "$AQUI/07_testes_fase_a.sql"
bash "$AQUI/09_concorrencia.sh" "$P" "$DIR" || FALHAS=$((FALHAS+1))
bash "$AQUI/11_api.sh" "$P" "$DIR" || FALHAS=$((FALHAS+1))
etapa "restauracao da copia de seguranca (dano simulado e desfeito)" ok "$AQUI/10_restauracao.sql"
etapa "reversao aplicada (so a FASE A existia)" ok "$RAIZ/reverter_v2_2.sql"
etapa "reversao reexecutada (idempotencia)" ok "$RAIZ/reverter_v2_2.sql"
etapa "conferencias pos-reversao" ok "$AQUI/08_pos_reversao_fase_a.sql"
etapa "FASE A recusada depois da reversao sem nova copia (dados mudaram desde a copia)" falha "$RAIZ/migracao_v2_2_fase_a.sql"
etapa "nova copia de seguranca conferida" ok "$RAIZ/backup_pre_fase_a.sql"
etapa "FASE A reaplicada depois da reversao" ok "$RAIZ/migracao_v2_2_fase_a.sql"
confere "dados identicos depois de migrar, reverter e migrar de novo" "select t.igual_antes()"
confere "tabelas novas vazias depois da reaplicacao (backup nao e restaurado sozinho)" "select (select count(*) from oe_elegibilidade) + (select count(*) from oe_proposta_decisao) = 0"
echo "-----"
$P -At -F ' | ' -c "select case when passou then 'ok   ' else 'FALHA' end, lpad(n::text,3,'0'), nome, case when passou then '' else detalhe end from t.resultado order by n"
echo "-----"
$P -At -c "select count(*) filter (where passou) || ' de ' || count(*) || ' testes de comportamento passaram' from t.resultado"
echo "etapas de ambiente com falha: $FALHAS"
RUINS=$($P -Atc "select count(*) from t.resultado where not passou")
EXEC "pg_ctl -D $DIR/dados stop -m fast" >/dev/null 2>&1
[ "$FALHAS" = 0 ] && [ "$RUINS" = 0 ]
