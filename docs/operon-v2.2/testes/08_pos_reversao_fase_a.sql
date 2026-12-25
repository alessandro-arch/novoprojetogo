-- Conferências depois de reverter a FASE A sozinha
\set ON_ERROR_STOP on
begin;
select t.caso('RA1 apos reverter: nenhuma tabela, coluna ou funcao da fase A', 'ok', 'postgres', null, $q$
  select t.exige((select count(*) from information_schema.tables where table_schema='public' and (table_name like 'oe_elegibilidade%' or table_name='oe_proposta_decisao')) = 0);
  select t.exige((select count(*) from information_schema.columns where table_schema='public' and table_name='oe_rodada'
                   and column_name in ('etapa','data_oficial','hora_declarada','fuso_original','prazo_estado','rodada_id','valor_reais')) = 0);
  select t.exige((select count(*) from pg_proc where pronamespace='public'::regnamespace and ((proname like 'oe_eleg%' or proname like 'oe_proposta%' or proname like 'oe_extracao_%decisao' or proname='oe_contrapartida_decidir' or proname='oe_territorio_normaliza') or proname = 'oe_rodada_valida_etapa')) = 0) $q$);
select t.caso('RA2 apos reverter: as 22 + 14 + 57 linhas e as demais tabelas seguem identicas ao estado anterior a migracao', 'ok', 'postgres', null, $q$
  select t.exige(t.igual_antes(), 'impressao digital mudou') $q$);
select t.caso('RA3 apos reverter: vocabulario de restricao_ies original (com somente_publicas, sem pendente_conflito)', 'ok', 'postgres', null, $q$
  select t.exige((select pg_get_constraintdef(oid) like '%somente_publicas%' and pg_get_constraintdef(oid) not like '%pendente_conflito%'
                    from pg_constraint where conname='oe_edital_restricao_ies_check')) $q$);
select t.caso('RA4 backup guarda classificacoes, evidencias, decisoes e historico', 'ok', 'postgres', null, $q$
  do $d$ declare r record; n bigint; ok int := 0; begin
    for r in select table_name from information_schema.tables where table_schema='oe_backup_v2_2' loop
      execute format('select count(*) from oe_backup_v2_2.%I', r.table_name) into n;
      if (r.table_name ~ '^oe_elegibilidade_(evidencia_|historico_)?\d' or r.table_name ~ '^oe_proposta_decisao_\d') and n >= 2 then ok := ok + 1; end if;
    end loop;
    perform t.exige(ok = 4, 'backups com dados: ' || ok);
  end $d$ $q$);
select t.caso('RA5 backup fora do alcance de usuario autenticado', '42501', 'authenticated', '00000000-0000-0000-0000-00000000a001', $q$
  do $d$ declare n text; begin
    select table_name into n from information_schema.tables where table_schema='oe_backup_v2_2' limit 1;
    execute format('select count(*) from oe_backup_v2_2.%I', coalesce(n, 'x'));
  end $d$ $q$);
select t.caso('RA6 propostas decididas antes da reversao continuam com a decisao humana (aprovado), nao voltam sozinhas a pendente', 'ok', 'postgres', null, $q$
  select t.exige((select count(*) = 2 and bool_and(status = 'aprovado' and revisado_por = '00000000-0000-0000-0000-00000000c001')
                    from oe_extracao where id in ('00000000-0000-0000-0000-0000000000b2','00000000-0000-0000-0000-0000000000b3'))) $q$);
select t.caso('RA7 Hermes continua gravando proposta depois da reversao', 'ok', 'service_role', null, $q$
  insert into oe_extracao (edital_id, campo, valor, confianca) values ('00000000-0000-0000-0000-0000000000e1','elegibilidade_participante','{}','baixa') $q$);
commit;
