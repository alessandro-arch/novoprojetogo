#!/usr/bin/env bash
# Duas conexões REAIS no PostgreSQL isolado; nunca usa o banco de produção.
set -eu
P="$1"; D="$2"
$P -c "insert into oe_extracao (id,edital_id,campo,valor,url_origem,confianca) values ('00000000-0000-0000-0000-00000000cc01','00000000-0000-0000-0000-0000000000e4','elegibilidade_participante','{\"tipo_participante\":\"empresa\",\"papel\":\"proponente\",\"natureza\":\"privada_com_fins_lucrativos\",\"estado\":\"permitido\",\"forma\":\"direta\",\"evidencia\":\"Empresas podem propor\"}','https://exemplo.test/e4.pdf','alta')" >/dev/null
$P -c "begin; set local role authenticated; select set_config('request.jwt.claims','{\"sub\":\"00000000-0000-0000-0000-00000000c001\"}',true); select oe_eleg_decidir('00000000-0000-0000-0000-00000000cc01','aprovar'); select pg_sleep(3); commit" >"$D/conc1" 2>&1 & PID=$!
# espera o lock efetivo na proposta, não um tempo arbitrário
for i in $(seq 1 100); do
  if [ "$($P -Atc "select exists(select 1 from pg_stat_activity where query like '%cc01%' and query like '%pg_sleep%' and wait_event='PgSleep')")" = t ]; then break; fi
  read -r -t .05 _ </dev/null || true
done
if $P -c "begin; set local role authenticated; select set_config('request.jwt.claims','{\"sub\":\"00000000-0000-0000-0000-00000000c002\"}',true); select oe_eleg_decidir('00000000-0000-0000-0000-00000000cc01','rejeitar',null,null,'Segunda decisao concorrente'); commit" >"$D/conc2" 2>&1; then echo 'FALHA | concorrencia aceitou duas decisoes'; exit 1; fi
wait "$PID"
$P -c "select t.exige((select count(*)=1 and bool_and(decisao='aprovar') from oe_proposta_decisao where extracao_id='00000000-0000-0000-0000-00000000cc01')); select t.exige((select status='aprovado' from oe_extracao where id='00000000-0000-0000-0000-00000000cc01'))" >/dev/null
# Evidência do coletor concorrente espera a classificação e é recusada depois do commit.
$P -c "insert into oe_extracao (id,edital_id,campo,valor,url_origem,confianca) values ('00000000-0000-0000-0000-00000000cc02','00000000-0000-0000-0000-0000000000e4','elegibilidade_participante','{\"tipo_participante\":\"empresa\",\"papel\":\"coexecutora\",\"natureza\":\"privada_com_fins_lucrativos\",\"estado\":\"permitido\",\"forma\":\"direta\",\"evidencia\":\"Empresas podem coexecutar\"}','https://exemplo.test/e4.pdf','alta'); insert into oe_elegibilidade(id,edital_id,tipo_participante,papel,natureza,estado) values('00000000-0000-0000-0000-00000000ce02','00000000-0000-0000-0000-0000000000e4','empresa','coexecutora','privada_com_fins_lucrativos','nao_informado')" >/dev/null
$P -c "begin; set local role authenticated; select set_config('request.jwt.claims','{\"sub\":\"00000000-0000-0000-0000-00000000c001\"}',true); select oe_eleg_decidir('00000000-0000-0000-0000-00000000cc02','aprovar'); select pg_sleep(3); commit" >"$D/conc3" 2>&1 & PID=$!
for i in $(seq 1 100); do
  if [ "$($P -Atc "select exists(select 1 from pg_stat_activity where query like '%cc02%' and query like '%pg_sleep%' and wait_event='PgSleep')")" = t ]; then break; fi
  read -r -t .05 _ </dev/null || true
done
if $P -c "set role service_role; insert into oe_elegibilidade_evidencia(elegibilidade_id,url,trecho) values('00000000-0000-0000-0000-00000000ce02','https://exemplo.test/tardia.pdf','evidencia tardia')" >"$D/conc4" 2>&1; then echo 'FALHA | evidencia tardia entrou'; exit 1; fi
wait "$PID"
$P -c "select t.exige((select count(*)=1 from oe_elegibilidade_evidencia where elegibilidade_id='00000000-0000-0000-0000-00000000ce02'))" >/dev/null
# Remove só as linhas de TESTE, como manutenção; nada real é tocado.
$P -c "delete from oe_proposta_decisao where extracao_id in ('00000000-0000-0000-0000-00000000cc01','00000000-0000-0000-0000-00000000cc02'); alter table oe_elegibilidade_historico disable trigger user; delete from oe_elegibilidade_historico where edital_id='00000000-0000-0000-0000-0000000000e4'; delete from oe_elegibilidade_evidencia where elegibilidade_id in (select id from oe_elegibilidade where edital_id='00000000-0000-0000-0000-0000000000e4'); delete from oe_elegibilidade where edital_id='00000000-0000-0000-0000-0000000000e4'; delete from oe_extracao where id in ('00000000-0000-0000-0000-00000000cc01','00000000-0000-0000-0000-00000000cc02')" >/dev/null
# Privilégios postgres no espelho permitem limpeza; no real, só manutenção explicitamente autorizada.
echo 'ok    | CONCORRENCIA duas decisoes na mesma proposta: so uma persiste'
echo 'ok    | CONCORRENCIA evidencia tardia da coleta espera e e recusada apos confirmacao'
