-- ============================================================================
-- REVERSÃO da migração v2.2 (fases A, B e C) · sem perda de dados
--
-- Rodar no SQL Editor do Supabase, apenas com aprovação de Alessandro.
-- Preserva TODO o dado pré-existente: só remove o que a migração criou.
--
-- O que mudou em relação à reversão da revisão 2:
--   [REV3-R1] Os backups iam para public.oe_bkp_*. Neste banco, tabela nova em public nasce
--             legível e gravável por anon e authenticated e sem RLS: o backup ficaria
--             exposto pela API a qualquer visitante. Agora vai para o schema oe_backup_v2_2,
--             que a API não expõe, com todos os privilégios revogados.
--   [REV3-R2] "create table if not exists ... as select" não copiava nada numa segunda
--             reversão (a tabela já existia) e mesmo assim derrubava os dados. Agora cada
--             reversão cria tabelas com carimbo de data e hora.
--   [REV3-R3] As colunas novas de oe_rodada eram apagadas sem backup. Agora são copiadas.
--   [REV3-R4] Linhas de ETAPA (rodada_id preenchido) viravam "rodadas" comuns ao perder a
--             coluna, corrompendo o cronograma. A reversão agora PARA se elas existirem:
--             o que fazer com elas é decisão humana (nunca DELETE automático).
--   [REV3-R5] O vocabulário restaurado era fixo e perdia somente_publicas. Agora é o
--             vocabulário atual menos pendente_conflito.
--   [REV3-R6] Desfaz também as fases B e C (trigger de publicação, políticas e trigger do coletor).
--   [FA-R7]   Desfaz a decisão atômica da fase A definitiva (função oe_eleg_decidir e tabela
--             oe_elegibilidade_decisao, copiada antes para o backup). As propostas de oe_extracao
--             NÃO são tocadas: as que a curadoria já decidiu continuam aprovado, editado ou
--             descartado, porque são decisões humanas no mecanismo que já existia. Devolvê-las a
--             pendente é decisão humana, com a consulta indicada no RELATORIO_FASE_A.md.
--   [RF-R8]   Revisão final: desfaz também os triggers de oe_extracao, as duas funções de decisão
--             (elegibilidade e contrapartida), o registro oe_proposta_decisao (copiado antes para
--             o backup) e as colunas novas da matriz. Trava as escritas enquanto roda.
--             Contrapartida CORRIGIDA: o valor corrigido continua em oe_extracao (status editado);
--             o texto original está no backup do registro de decisões (coluna proposta).
--   Serve também para reverter só a fase A: os passos das fases B e C não fazem nada se elas
--   não foram aplicadas.
-- ============================================================================

begin;
set local lock_timeout = '5s';
lock table public.oe_extracao, public.oe_edital, public.oe_rodada in share row exclusive mode;

-- ---------------------------------------------------------------------------
-- 0. Travas: situações em que reverter estragaria dado
-- ---------------------------------------------------------------------------
do $$
declare n int;
begin
  if exists (select 1 from information_schema.columns
              where table_schema='public' and table_name='oe_rodada' and column_name='rodada_id') then
    execute 'select count(*) from public.oe_rodada where rodada_id is not null' into n;
    if n > 0 then
      raise exception 'Reversao interrompida: existem % linha(s) de etapa em oe_rodada (rodada_id preenchido). '
        'Sem a coluna elas passariam a valer como rodadas de inscricao. Decida antes o destino delas.', n;
    end if;
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- 1. Backup do dado novo, fora do alcance da API, um conjunto por reversão
-- ---------------------------------------------------------------------------
create schema if not exists oe_backup_v2_2;
revoke all on schema oe_backup_v2_2 from public, anon, authenticated, service_role;

do $$
declare
  v_sufixo text := to_char(clock_timestamp(), 'YYYYMMDD_HH24MISS_US') || '_' || substring(replace(gen_random_uuid()::text,'-','') from 1 for 8);
  t text; n bigint;
begin
  foreach t in array array['oe_elegibilidade','oe_elegibilidade_evidencia','oe_elegibilidade_historico','oe_proposta_decisao','oe_elegibilidade_decisao'] loop
    if to_regclass('public.' || t) is not null then
      execute format('create table oe_backup_v2_2.%I as select * from public.%I', t || '_' || v_sufixo, t);
      execute format('select count(*) from oe_backup_v2_2.%I', t || '_' || v_sufixo) into n;
      raise notice 'backup: oe_backup_v2_2.% (% linha(s))', t || '_' || v_sufixo, n;
    end if;
  end loop;

  if exists (select 1 from information_schema.columns
              where table_schema='public' and table_name='oe_rodada' and column_name='prazo_estado') then
    execute format(
      'create table oe_backup_v2_2.%I as
         select id, edital_id, etapa, data_oficial, hora_declarada, fuso_original,
                prazo_estado, rodada_id, valor_reais
           from public.oe_rodada
          where etapa is not null or data_oficial is not null or hora_declarada is not null
             or fuso_original is not null or prazo_estado is not null or valor_reais is not null',
      'oe_rodada_colunas_' || v_sufixo);
    execute format('select count(*) from oe_backup_v2_2.%I', 'oe_rodada_colunas_' || v_sufixo) into n;
    raise notice 'backup: oe_backup_v2_2.% (% linha(s))', 'oe_rodada_colunas_' || v_sufixo, n;
  end if;
end $$;
revoke all on all tables in schema oe_backup_v2_2 from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 2. FASE B · bloqueio de publicação
-- ---------------------------------------------------------------------------
drop trigger if exists oe_edital_bloqueia_publicacao_trg on public.oe_edital;
drop function if exists public.oe_edital_bloqueia_publicacao();
drop function if exists public.oe_pendencias_publicacao(uuid, text);

-- ---------------------------------------------------------------------------
-- 3. FASE C · papel do coletor (o papel em si é mantido: removê-lo é decisão humana)
-- ---------------------------------------------------------------------------
drop trigger if exists oe_edital_protege_valor_confirmado_trg on public.oe_edital;
drop function if exists public.oe_edital_protege_valor_confirmado();

do $$
declare p record;
begin
  if exists (select 1 from pg_roles where rolname='operon_coletor') then
    for p in select schemaname, tablename, policyname from pg_policies
              where schemaname='public' and roles = array['operon_coletor']::name[] loop
      execute format('drop policy %I on %I.%I', p.policyname, p.schemaname, p.tablename);
    end loop;
    revoke all on all tables in schema public from operon_coletor;
    revoke usage on schema public from operon_coletor;
    revoke usage on schema auth from operon_coletor;
    if exists (select 1 from pg_auth_members m join pg_roles r on r.oid=m.roleid join pg_roles a on a.oid=m.member
                where r.rolname='operon_coletor' and a.rolname='authenticator') then
      revoke operon_coletor from authenticator;
    end if;
    raise notice 'privilegios e politicas de operon_coletor removidos (papel mantido)';
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- 4. FASE A · triggers, funções e tabelas novas (as filhas saem antes das mães)
-- ---------------------------------------------------------------------------
drop trigger if exists oe_extracao_confere_decisao_trg on public.oe_extracao;
drop trigger if exists oe_extracao_protege_decisao_ins on public.oe_extracao;
drop trigger if exists oe_extracao_protege_decisao_upd on public.oe_extracao;
drop trigger if exists oe_extracao_protege_decisao_del on public.oe_extracao;
drop function if exists public.oe_extracao_confere_decisao();
drop function if exists public.oe_extracao_protege_decisao();
drop function if exists public.oe_eleg_decidir(uuid, text, jsonb, jsonb, text, int);
drop function if exists public.oe_eleg_decidir(uuid, text, jsonb, jsonb, text);
drop function if exists public.oe_contrapartida_decidir(uuid, text, jsonb, text, boolean);
drop table if exists public.oe_proposta_decisao;
drop table if exists public.oe_elegibilidade_decisao;
drop function if exists public.oe_proposta_decisao_protege();
drop function if exists public.oe_eleg_decisao_carimba();
drop table if exists public.oe_elegibilidade_historico;
drop table if exists public.oe_elegibilidade_evidencia;
drop table if exists public.oe_elegibilidade;
drop function if exists public.oe_eleg_registra_historico();
drop function if exists public.oe_eleg_valida_estado();
drop function if exists public.oe_eleg_valida_evidencias();
drop function if exists public.oe_eleg_confere(uuid);
drop function if exists public.oe_eleg_evid_mesmo_edital();
drop function if exists public.oe_eleg_evid_protege();
drop function if exists public.oe_territorio_normaliza(text);
drop function if exists public.oe_eleg_protege_curadoria();

-- ---------------------------------------------------------------------------
-- 5. Colunas novas de oe_rodada (trigger e constraints antes das colunas)
-- ---------------------------------------------------------------------------
drop trigger if exists oe_rodada_valida_etapa_trg on public.oe_rodada;
drop function if exists public.oe_rodada_valida_etapa();
drop index if exists public.oe_rodada_rodada_idx;

alter table public.oe_rodada drop constraint if exists oe_rodada_rodada_fk;
alter table public.oe_rodada drop constraint if exists oe_rodada_id_edital_uk;
alter table public.oe_rodada drop constraint if exists oe_rodada_prazo_estado_check;
alter table public.oe_rodada drop constraint if exists oe_rodada_etapa_check;
alter table public.oe_rodada drop constraint if exists oe_rodada_etapa_vinculo_check;
alter table public.oe_rodada drop constraint if exists oe_rodada_hora_confirmada_check;
alter table public.oe_rodada drop constraint if exists oe_rodada_hora_desconhecida_check;
alter table public.oe_rodada drop constraint if exists oe_rodada_valor_check;

alter table public.oe_rodada
  drop column if exists etapa,
  drop column if exists data_oficial,
  drop column if exists hora_declarada,
  drop column if exists fuso_original,
  drop column if exists prazo_estado,
  drop column if exists rodada_id,
  drop column if exists valor_reais;

comment on column public.oe_rodada.prazo_fim is null;

-- ---------------------------------------------------------------------------
-- 6. Vocabulário de restricao_ies: o atual, menos pendente_conflito, e só se ninguém usa
-- ---------------------------------------------------------------------------
do $$
declare
  v_nome text; v_def text; v_vals text; v_uso int;
begin
  select conname, pg_get_constraintdef(oid) into v_nome, v_def
    from pg_constraint
   where conrelid='public.oe_edital'::regclass and contype='c'
     and pg_get_constraintdef(oid) ilike '%restricao_ies%'
   limit 1;
  if v_def is null or v_def not ilike '%pendente_conflito%' then
    raise notice 'vocabulario de restricao_ies ja esta sem pendente_conflito: nada a fazer';
    return;
  end if;

  select count(*) into v_uso from public.oe_edital where restricao_ies = 'pendente_conflito';
  if v_uso > 0 then
    raise notice 'VOCABULARIO MANTIDO: % ficha(s) usam pendente_conflito. O restante da reversao '
                 'segue; reclassifique as fichas e rode de novo para retirar o valor.', v_uso;
    return;
  end if;

  select string_agg(distinct quote_literal(m[1]), ',' order by quote_literal(m[1]))
    into v_vals
    from regexp_matches(v_def, '''([^'']+)''', 'g') as m
   where m[1] <> 'pendente_conflito';
  if v_vals is null or v_vals = '' then
    raise exception 'Nao consegui ler o vocabulario atual de restricao_ies (%). Reversao abortada.', v_def;
  end if;

  execute format('alter table public.oe_edital drop constraint %I', v_nome);
  execute format('alter table public.oe_edital add constraint oe_edital_restricao_ies_check '
                 'check (restricao_ies is null or restricao_ies in (%s))', v_vals);
  raise notice 'vocabulario de restricao_ies restaurado: %', v_vals;
end $$;

commit;

-- ---------------------------------------------------------------------------
-- 7. Conferência: nada da v2.1 deve aparecer; fichas e rodadas preservadas
-- ---------------------------------------------------------------------------
select 'tabelas novas' as o_que, count(*)::text as qtd
  from information_schema.tables
 where table_schema='public' and (table_name like 'oe_elegibilidade%' or table_name = 'oe_proposta_decisao')
union all
select 'triggers em oe_extracao', count(*)::text from pg_trigger where not tgisinternal and tgrelid = 'public.oe_extracao'::regclass
union all
select 'colunas novas em oe_rodada', count(*)::text
  from information_schema.columns
 where table_schema='public' and table_name='oe_rodada'
   and column_name in ('etapa','data_oficial','hora_declarada','fuso_original',
                       'prazo_estado','rodada_id','valor_reais')
union all
select 'funcoes e triggers da v2.1', count(*)::text from pg_proc
 where pronamespace='public'::regnamespace
   and proname in ('oe_eleg_protege_curadoria','oe_eleg_confere','oe_eleg_valida_evidencias',
                   'oe_eleg_valida_estado','oe_eleg_evid_mesmo_edital','oe_eleg_registra_historico',
                   'oe_eleg_decidir','oe_eleg_decisao_carimba','oe_contrapartida_decidir','oe_proposta_decisao_protege',
                   'oe_extracao_protege_decisao','oe_extracao_confere_decisao','oe_eleg_evid_protege','oe_territorio_normaliza',
                   'oe_rodada_valida_etapa','oe_pendencias_publicacao','oe_edital_bloqueia_publicacao',
                   'oe_edital_protege_valor_confirmado')
union all
select 'politicas do coletor', count(*)::text from pg_policies
 where schemaname='public' and 'operon_coletor' = any(roles)
union all
select 'backups guardados', count(*)::text from information_schema.tables where table_schema='oe_backup_v2_2'
union all
select 'vocabulario restricao_ies', pg_get_constraintdef(oid) from pg_constraint
 where conrelid='public.oe_edital'::regclass and conname='oe_edital_restricao_ies_check'
union all
select 'fichas preservadas', count(*)::text from public.oe_edital
union all
select 'rodadas preservadas', count(*)::text from public.oe_rodada;
