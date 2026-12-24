-- Conferências depois da reversão
\set ON_ERROR_STOP on
begin;
select t.caso('R2 apos reverter: nenhuma tabela, coluna, funcao ou politica da v2.1', 'ok', 'postgres', null, $q$
  select t.exige((select count(*) from information_schema.tables where table_schema='public' and table_name like 'oe_elegibilidade%') = 0);
  select t.exige((select count(*) from information_schema.columns where table_schema='public' and table_name='oe_rodada'
                   and column_name in ('etapa','data_oficial','hora_declarada','fuso_original','prazo_estado','rodada_id','valor_reais')) = 0);
  select t.exige((select count(*) from pg_proc where pronamespace='public'::regnamespace and (proname like 'oe_eleg%' or proname in
                   ('oe_rodada_valida_etapa','oe_pendencias_publicacao','oe_edital_bloqueia_publicacao','oe_edital_protege_valor_confirmado'))) = 0);
  select t.exige((select count(*) from pg_policies where 'operon_coletor' = any(roles)) = 0) $q$);
select t.caso('R3 apos reverter: editais, rodadas, documentos e seguidores preservados', 'ok', 'postgres', null, $q$
  select t.exige((select count(*) from oe_edital) = 4 and (select count(*) from oe_rodada) = 2
             and (select count(*) from oe_documento) = 3 and (select count(*) from oe_seguidor_edital) = 1);
  select t.exige((select objetivo from oe_edital where id='00000000-0000-0000-0000-0000000000e1') = 'Objetivo curado') $q$);
select t.caso('R4 apos reverter: vocabulario original, COM somente_publicas e sem pendente_conflito', 'ok', 'postgres', null, $q$
  select t.exige((select pg_get_constraintdef(oid) like '%somente_publicas%' and pg_get_constraintdef(oid) not like '%pendente_conflito%'
                    from pg_constraint where conname='oe_edital_restricao_ies_check')) $q$);
select t.caso('R5 backup guardado: classificacoes, evidencias, historico e colunas de rodada', 'ok', 'postgres', null, $q$
  select t.exige((select count(*) from information_schema.tables where table_schema='oe_backup_v2_2') >= 4) $q$);
select t.caso('R6 backup fora do alcance de usuario autenticado', '42501', 'authenticated', '00000000-0000-0000-0000-00000000a001', $q$
  do $d$ declare n text; begin
    select table_name into n from information_schema.tables where table_schema='oe_backup_v2_2' limit 1;
    execute format('select count(*) from oe_backup_v2_2.%I', coalesce(n, 'oe_elegibilidade_x'));
  end $d$ $q$);
select t.caso('R7 coletor sem privilegio algum depois da reversao', '42501', 'operon_coletor', null, $q$ select count(*) from oe_edital $q$);
commit;
