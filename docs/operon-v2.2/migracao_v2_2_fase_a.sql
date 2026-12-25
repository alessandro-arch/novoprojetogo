-- ============================================================================
-- Operon Fomento · migração para o Contrato de Dados v2.2   (24/12/2026)
-- VERSÃO DEFINITIVA DA FASE A · REVISÃO FINAL (pré-autorização de produção).
-- O que esta revisão final acrescenta [RF-nn], pedido por Alessandro em 24/12/2026:
--   [RF-01] decisão sobre proposta SÓ pelo fluxo atômico, também pela API direta: as funções de
--           decisão passam a rodar como dono (SECURITY DEFINER); confirmar classificação, revisar
--           proposta e registrar decisão fora delas é recusado pelo banco (triggers), inclusive
--           para a chave atual do coletor. Para isso a fase A passa a criar triggers em
--           oe_extracao, restritos a campo = elegibilidade_participante / contrapartida_estruturada.
--   [RF-02] classificação confirmada não recebe evidência fora de uma decisão humana; evidência
--           que o coletor juntou a uma classificação ainda proposta só entra na confirmação se a
--           curadoria declarar que a conferiu (_previas_conferidas).
--   [RF-03] território: vazio = DESCONHECIDO. "nacional" e siglas de UF só são gravados com
--           evidência explícita (aspecto = territorio). O texto declarado é sempre preservado.
--   [RF-04] a matriz guarda condicoes_aplicaveis, identificacao ("outra") e o aspecto de cada
--           evidência; a chave única passa a incluir a identificação.
--   [RF-05] revisão de contrapartida_estruturada persistida no próprio oe_extracao
--           (oe_contrapartida_decidir), com registro de decisão; proposta superada não é revisada.
--   [RF-06] a migração trava as escritas, exige cópia de segurança conferida e idêntica aos dados
--           do momento, e se desfaz sozinha se alguma linha existente mudar.
-- Em relação à versão anterior da fase A definitiva:
--   [FA-01] decisão humana atômica: função oe_eleg_decidir + registro de decisão
--   [FA-02] "análise pendente" não pode ser confirmada (antes só a tela impedia)
--   [FA-03] verificação prévia das colunas de oe_extracao usadas pela decisão
-- A fase A NÃO cria trigger em oe_edital, oe_documento ou oe_evento, NÃO ativa o bloqueio de
-- publicação (fase B) e NÃO cria o papel do coletor (fase C). Em oe_extracao cria apenas os
-- triggers de [RF-01], que não disparam para os demais campos nem para proposta pendente comum.
-- Substitui a revisão 3 da v2.1. Acrescenta a correção jurídica [V2.2-01..04]:
-- Lei nº 10.973/2004, art. 2º, V: ICT é entidade pública ou privada SEM fins lucrativos.
-- FASE A · ESQUEMA.  ADITIVA · TRANSACIONAL · IDEMPOTENTE · REVERSÍVEL
--
-- NÃO EXECUTAR sem aprovação de Alessandro. Rodar no SQL Editor do Supabase.
-- Revisão conjunta ProjetoGO (Lovable) sobre a revisão 2 do Hermes. Nenhum nome de
-- tabela ou coluna foi alterado. Cada ajuste está marcado com [REV3-nn] e explicado
-- em DIAGNOSTICO_E_REVISAO_v2_2.md.
--
-- Ordem de execução:
--   FASE A (este arquivo)            esquema, RLS e validações
--   FASE B  ..._fase_b_...sql        bloqueio de publicação no banco (só depois das telas)
--   FASE C  ..._fase_c_...sql        papel de menor privilégio do coletor (decisão humana)
--   reverter_v2_2.sql           desfaz A, B e C sem perda
-- ============================================================================

begin;
set local lock_timeout = '5s';   -- [REV3-01] não fica preso atrás de uma coleta em andamento

-- [RF-06] Escritas suspensas enquanto a migração roda (leituras do portal continuam).
-- Se o Hermes ou a curadoria estiverem gravando, a migração desiste em 5 s sem alterar nada.
lock table public.oe_extracao, public.oe_edital, public.oe_rodada, public.oe_documento,
           public.oe_evento, public.oe_seguidor_edital in share row exclusive mode;

-- [RF-06] Só migra com cópia de segurança conferida E idêntica aos dados deste instante.
do $$
declare v_conj text; v_dif text;
begin
  if current_user not in ('postgres','supabase_admin') then
    raise exception 'Execute no SQL Editor do Supabase (papel postgres). Papel atual: %. Migracao abortada.', current_user;
  end if;
  if to_regprocedure('oe_backup_pre_fase_a.impressao()') is null
     or to_regclass('oe_backup_pre_fase_a.manifesto') is null then
    raise exception 'Copia de seguranca previa ausente: rode backup_pre_fase_a.sql antes. Migracao abortada.';
  end if;
  select conjunto into v_conj from oe_backup_pre_fase_a.manifesto order by criado_em desc, conjunto desc limit 1;
  if v_conj is null then
    raise exception 'Copia de seguranca previa vazia: rode backup_pre_fase_a.sql antes. Migracao abortada.';
  end if;
  if exists (select 1 from oe_backup_pre_fase_a.manifesto where conjunto = v_conj and not conferido) then
    raise exception 'A copia de seguranca % nao foi conferida. Refaca backup_pre_fase_a.sql. Migracao abortada.', v_conj;
  end if;
  select string_agg(coalesce(i.tabela, m.tabela), ', ') into v_dif
    from oe_backup_pre_fase_a.impressao() i
    full join (select * from oe_backup_pre_fase_a.manifesto where conjunto = v_conj) m using (tabela)
   where i.linhas is distinct from m.linhas or i.impressao is distinct from m.impressao;
  if v_dif is not null then
    raise exception 'Os dados mudaram depois da copia de seguranca % (%): as escritas nao estavam suspensas. Suspenda coleta e curadoria, refaca backup_pre_fase_a.sql e execute de novo. Migracao abortada.', v_conj, v_dif;
  end if;
  create temp table _fa_antes on commit drop as select * from oe_backup_pre_fase_a.impressao();
  raise notice 'copia de seguranca % conferida e identica aos dados atuais', v_conj;
end $$;

-- ============================================================================
-- 0. VERIFICAÇÃO PRÉVIA DO SCHEMA (só lê e avisa; não altera nada)
-- ============================================================================
do $$
declare v text; n int;
begin
  raise notice '--- verificacao previa ---';
  foreach v in array array['oe_edital','oe_rodada','oe_documento','oe_evento','oe_extracao',
                           'oe_fonte','oe_coleta','oe_snapshot','oe_envio','oe_destinatario',
                           'oe_seguidor_edital','oe_org_config'] loop
    if not exists (select 1 from information_schema.tables
                    where table_schema='public' and table_name=v) then
      raise exception 'Tabela % nao existe: schema diferente do esperado. Migracao abortada.', v;
    end if;
  end loop;
  raise notice 'as 12 tabelas oe_* existem';

  -- [FA-03] a decisão atômica lê e marca a proposta em oe_extracao: confere as colunas
  foreach v in array array['campo','valor','status','revisado_por','revisado_em','documento_id',
                           'pagina','trecho_origem','url_origem','edital_id'] loop
    if not exists (select 1 from information_schema.columns
                    where table_schema='public' and table_name='oe_extracao' and column_name=v) then
      raise exception 'Coluna oe_extracao.% nao existe: schema diferente do esperado. Migracao abortada.', v;
    end if;
  end loop;

  -- [REV3-02] as políticas novas dependem destas funções, que já existem em produção
  if to_regprocedure('public.oe_is_curador()') is null then
    raise exception 'Funcao public.oe_is_curador() nao existe. Migracao abortada.';
  end if;
  if to_regprocedure('auth.uid()') is null then
    raise exception 'Funcao auth.uid() nao existe. Migracao abortada.';
  end if;

  -- [RF-01] a versão anterior deste pacote usava outro nome para o registro de decisões
  if to_regclass('public.oe_elegibilidade_decisao') is not null then
    raise exception 'Existe oe_elegibilidade_decisao (versao anterior da fase A). Rode reverter_v2_2.sql antes. Migracao abortada.';
  end if;

  if exists (select 1 from information_schema.tables
              where table_schema='public' and table_name='oe_elegibilidade') then
    raise notice 'oe_elegibilidade JA EXISTE: a migracao apenas completa o que falta';
  end if;

  -- [REV3-03] mais de um check sobre restricao_ies tornaria a troca ambígua: aborta
  select count(*) into n from pg_constraint
   where conrelid='public.oe_edital'::regclass and contype='c'
     and pg_get_constraintdef(oid) ilike '%restricao_ies%';
  if n > 1 then
    raise exception 'Ha % checks sobre restricao_ies; esperado no maximo 1. Migracao abortada.', n;
  end if;
end $$;

-- ============================================================================
-- 1. restricao_ies · alteração ESPECÍFICA, preservando os valores existentes
--    Produção hoje (conferido em 24/12/2026): sem_restricao,
--    exclui_privadas_com_fins_lucrativos, somente_publicas, outra, nao_informado.
-- ============================================================================
do $$
declare
  v_nome text;
  v_def  text;
  v_vals text;
begin
  select conname, pg_get_constraintdef(oid) into v_nome, v_def
    from pg_constraint
   where conrelid='public.oe_edital'::regclass and contype='c'
     and pg_get_constraintdef(oid) ilike '%restricao_ies%'
   limit 1;

  if v_def is null then
    raise notice 'nao existe check em restricao_ies: criando com o vocabulario conhecido';
    -- [REV3-04] a revisão 2 esquecia somente_publicas, valor que a curadoria já oferece
    v_vals := '''exclui_privadas_com_fins_lucrativos'',''nao_informado'',''outra'',''sem_restricao'',''somente_publicas''';
  else
    if v_def ilike '%pendente_conflito%' then
      raise notice 'restricao_ies ja aceita pendente_conflito: nada a fazer';
      return;
    end if;

    select string_agg(distinct quote_literal(m[1]), ',' order by quote_literal(m[1]))
      into v_vals
      from regexp_matches(v_def, '''([^'']+)''', 'g') as m;

    if v_vals is null or v_vals = '' then
      raise exception 'Nao consegui ler o vocabulario atual de restricao_ies (%). '
                      'Migracao abortada para nao apagar valores.', v_def;
    end if;

    execute format('alter table public.oe_edital drop constraint %I', v_nome);
  end if;

  execute format(
    'alter table public.oe_edital add constraint oe_edital_restricao_ies_check '
    'check (restricao_ies is null or restricao_ies in (%s,''pendente_conflito''))', v_vals);
  raise notice 'vocabulario de restricao_ies: % + pendente_conflito', v_vals;
end $$;

-- ============================================================================
-- 2. oe_elegibilidade · chave edital × tipo × papel × natureza
-- ============================================================================
create table if not exists public.oe_elegibilidade (
  id                 uuid primary key default gen_random_uuid(),
  edital_id          uuid not null references public.oe_edital(id) on delete restrict,
  tipo_participante  text not null check (tipo_participante in
                       ('ies','ict','empresa','pesquisador','organizacao_social','orgao_publico','outra')),
  papel              text not null check (papel in
                       ('proponente','executora','coexecutora','parceira','beneficiaria')),
  natureza           text not null check (natureza in
                       ('publica','privada_sem_fins_lucrativos','privada_com_fins_lucrativos',
                        'nao_aplicavel','nao_informado')),
  forma              text check (forma in ('direta','condicionada','proibida')),
  -- [V2.2-05] incompativel_juridicamente: o edital exige uma categoria da qual o participante
  -- não faz parte por definição legal, SEM vedá-lo expressamente. Não é o mesmo que proibido.
  estado             text not null constraint oe_elegibilidade_estado_check check (estado in
                       ('permitido','proibido','condicionado','nao_informado',
                        'pendente_analise','conflito_documental','incompativel_juridicamente')),
  condicao           text,
  territorio         text,
  -- [RF-03][RF-04] o que o documento ou a proposta declaram, preservado como veio
  territorio_declarado text,
  identificacao        text,
  condicoes_aplicaveis jsonb,
  status             text not null default 'proposto' check (status in ('proposto','confirmado')),
  confirmado_por     uuid,
  confirmado_em      timestamptz,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),

  -- [V2.2-01] Lei 10.973/2004, art. 2º, V: não existe ICT privada com fins lucrativos.
  -- A combinação não é uma vedação do edital: é inválida, e por isso não pode nem ser gravada.
  -- (A mensagem clara vem do trigger oe_eleg_protege_curadoria; este check é a rede de segurança.)
  constraint oe_elegibilidade_ict_natureza_ok check (
    not (tipo_participante = 'ict' and natureza = 'privada_com_fins_lucrativos')),

  -- [REV3-05] estado × forma: a revisão 2 só barrava proibido+direta. Ficavam aceitos
  -- proibido+condicionada, permitido+proibida e permitido+condicionada, todos contraditórios.
  constraint oe_elegibilidade_forma_ok check (
        not (estado = 'proibido'  and forma in ('direta','condicionada'))
    and not (forma  = 'proibida'  and estado <> 'proibido')
    and not (estado = 'permitido' and forma = 'condicionada')),
  -- [REV3-06] a condição é obrigatória também quando a forma é condicionada (contrato 2.4)
  constraint oe_elegibilidade_condicao_ok check (
    not ((estado = 'condicionado' or forma = 'condicionada') and coalesce(btrim(condicao),'') = '')),
  constraint oe_elegibilidade_direta_ok check (
    not (forma='direta' and coalesce(btrim(condicao),'')<>'')),
  -- [V2.2-05] incompatibilidade jurídica não tem forma de participação: "proibida" é só para
  -- vedação declarada (já barrado em forma_ok) e "direta"/"condicionada" seriam contraditórias.
  constraint oe_elegibilidade_sem_forma_ok check (
    estado not in ('nao_informado','pendente_analise','incompativel_juridicamente') or forma is null),
  -- [REV3-07] nos dois sentidos: proposta não carrega nome de quem confirmou
  constraint oe_elegibilidade_confirmacao_ok check (
       (status = 'confirmado' and confirmado_por is not null and confirmado_em is not null)
    or (status = 'proposto'   and confirmado_por is null     and confirmado_em is null))
);

-- Privilégios e RLS no mesmo bloco da criação (default privileges da produção são amplos).
revoke all on public.oe_elegibilidade from public, anon, authenticated, service_role;
grant select, insert, update on public.oe_elegibilidade to authenticated, service_role;
alter table public.oe_elegibilidade enable row level security;
drop policy if exists oe_eleg_leitura on public.oe_elegibilidade;
create policy oe_eleg_leitura on public.oe_elegibilidade for select to authenticated
  using (public.oe_is_curador() or (status='confirmado' and exists
    (select 1 from public.oe_edital e where e.id=oe_elegibilidade.edital_id and e.status_curadoria='publicado')));
drop policy if exists oe_eleg_curadoria on public.oe_elegibilidade;
create policy oe_eleg_curadoria on public.oe_elegibilidade for insert to authenticated with check(public.oe_is_curador());
drop policy if exists oe_eleg_curadoria_upd on public.oe_elegibilidade;
create policy oe_eleg_curadoria_upd on public.oe_elegibilidade for update to authenticated
  using(public.oe_is_curador()) with check(public.oe_is_curador());

comment on table public.oe_elegibilidade is
  'Elegibilidade por participante, papel e natureza (Contrato de Dados v2.2). '
  'status=confirmado so pela curadoria humana autenticada: confirmado_por e confirmado_em sao '
  'carimbados pelo banco (trigger oe_eleg_protege_curadoria), nunca informados por quem escreve.';
-- [RF-03][RF-04] colunas e regras novas, também em banco onde a tabela já existia
alter table public.oe_elegibilidade add column if not exists territorio_declarado text;
alter table public.oe_elegibilidade add column if not exists identificacao        text;
alter table public.oe_elegibilidade add column if not exists condicoes_aplicaveis jsonb;

alter table public.oe_elegibilidade drop constraint if exists oe_elegibilidade_territorio_ok;
alter table public.oe_elegibilidade add constraint oe_elegibilidade_territorio_ok check (
  territorio is null or territorio = 'nacional'
  or territorio ~ '^(AC|AL|AP|AM|BA|CE|DF|ES|GO|MA|MT|MS|MG|PA|PB|PR|PE|PI|RJ|RN|RS|RO|RR|SC|SP|SE|TO)(,(AC|AL|AP|AM|BA|CE|DF|ES|GO|MA|MT|MS|MG|PA|PB|PR|PE|PI|RJ|RN|RS|RO|RR|SC|SP|SE|TO))*$');
alter table public.oe_elegibilidade drop constraint if exists oe_elegibilidade_condicoes_ok;
alter table public.oe_elegibilidade add constraint oe_elegibilidade_condicoes_ok check (
  condicoes_aplicaveis is null or jsonb_typeof(condicoes_aplicaveis) = 'array');
-- "outra" só entra na matriz confirmada dizendo quem é o participante
alter table public.oe_elegibilidade drop constraint if exists oe_elegibilidade_outra_ok;
alter table public.oe_elegibilidade add constraint oe_elegibilidade_outra_ok check (
  not (status = 'confirmado' and tipo_participante = 'outra' and coalesce(btrim(identificacao),'') = ''));
-- [RF-04] dois participantes "outra" diferentes (ex.: cooperativa e organização social) no mesmo
-- edital, papel e natureza não podem colidir: a identificação entra na chave única.
alter table public.oe_elegibilidade drop constraint if exists oe_elegibilidade_chave;
create unique index if not exists oe_elegibilidade_chave_idx on public.oe_elegibilidade
  (edital_id, tipo_participante, papel, natureza, lower(btrim(coalesce(identificacao,''))));

-- [V2.2-01] banco em que a tabela já existia (revisão anterior aplicada em ambiente de teste):
-- acrescenta o check. Se houver linha inválida, PARA e lista; nada é apagado nem reclassificado.
do $$
declare n int;
begin
  if not exists (select 1 from pg_constraint where conrelid='public.oe_elegibilidade'::regclass
                    and conname='oe_elegibilidade_ict_natureza_ok') then
    select count(*) into n from public.oe_elegibilidade
     where tipo_participante='ict' and natureza='privada_com_fins_lucrativos';
    if n > 0 then
      raise exception 'Ha % classificacao(oes) ICT x privada_com_fins_lucrativos. Revise-as manualmente (a evidencia deve ser mantida) antes de migrar. Abortado.', n;
    end if;
    alter table public.oe_elegibilidade add constraint oe_elegibilidade_ict_natureza_ok
      check (not (tipo_participante = 'ict' and natureza = 'privada_com_fins_lucrativos'));
  end if;
end $$;

-- [V2.2-05] banco em que a tabela já existia sem o estado incompativel_juridicamente: troca os
-- dois checks pela versão atual. É só ampliação de vocabulário; nenhuma linha é alterada.
alter table public.oe_elegibilidade drop constraint if exists oe_elegibilidade_estado_check;
alter table public.oe_elegibilidade add constraint oe_elegibilidade_estado_check check (estado in
  ('permitido','proibido','condicionado','nao_informado','pendente_analise','conflito_documental',
   'incompativel_juridicamente'));
alter table public.oe_elegibilidade drop constraint if exists oe_elegibilidade_sem_forma_ok;
alter table public.oe_elegibilidade add constraint oe_elegibilidade_sem_forma_ok check (
  estado not in ('nao_informado','pendente_analise','incompativel_juridicamente') or forma is null);

comment on column public.oe_elegibilidade.estado is
  'permitido, proibido e condicionado: o que o edital declara. incompativel_juridicamente: o edital '
  'exige uma categoria (ex.: ICT) da qual o participante nao faz parte por definicao legal, sem '
  'veda-lo expressamente; nao se confunde com proibido (vedacao declarada). Antes de registrar '
  'proibido, verificar se ha outra categoria permitida no mesmo edital. nao_informado e '
  'pendente_analise nunca equivalem a permitido.';
comment on column public.oe_elegibilidade.natureza is
  'Natureza juridica do participante, dimensao independente de tipo_participante e de papel. '
  'IES: publica, privada_sem_fins_lucrativos ou privada_com_fins_lucrativos. '
  'ICT: somente publica ou privada_sem_fins_lucrativos (Lei 10.973/2004, art. 2, V); natureza '
  'desconhecida de ICT fica como proposta pendente e nao pode ser confirmada. '
  'Empresa: privada_com_fins_lucrativos por padrao; outra natureza exige evidencia expressa. '
  'A elegibilidade de um tipo nunca e deduzida da de outro (empresa aceita nao autoriza IES).';
comment on column public.oe_elegibilidade.territorio is
  'Exigencia territorial do PARTICIPANTE neste papel, distinta de oe_edital.abrangencia. '
  'NULL = DESCONHECIDO: nunca significa nacional nem qualquer UF. "nacional" = o documento declara '
  'abrangencia nacional ou participacao de qualquer UF; siglas de UF separadas por virgula (ex.: '
  '"ES" ou "ES,MG") = restricao declarada. Qualquer valor preenchido exige evidencia com '
  'aspecto = territorio. Nao se deduz de outra linha, de outro papel nem do edital.';
comment on column public.oe_elegibilidade.territorio_declarado is
  'Texto de territorio como veio do documento ou da proposta do coletor. Preservado sempre; '
  'nao alimenta filtro.';
comment on column public.oe_elegibilidade.identificacao is
  'Quem e o participante quando tipo_participante = outra (ex.: Cooperativa). Obrigatoria para confirmar.';
comment on column public.oe_elegibilidade.condicoes_aplicaveis is
  'Condicoes especificas aplicaveis a este participante e papel, como lista (preservada da proposta).';

-- [RF-03] texto de território -> vocabulário. O que não for reconhecido volta NULL (desconhecido).
create or replace function public.oe_territorio_normaliza(_t text) returns text
language plpgsql immutable set search_path = public as $$
declare v text := upper(translate(btrim(coalesce(_t,'')), 'áàâãéêíóôõúçÁÀÂÃÉÊÍÓÔÕÚÇ', 'aaaaeeiooooucAAAAEEIOOOUC'));
begin
  if v = '' then return null; end if;
  if v in ('NACIONAL','TODO BRASIL','TODO O BRASIL','BRASIL','BR','QUALQUER UF','TODAS AS UFS','TODAS AS UF',
           'TERRITORIO NACIONAL','TODO O TERRITORIO NACIONAL','ABRANGENCIA NACIONAL') then
    return 'nacional';
  end if;
  v := regexp_replace(v, '\s*[,;/]\s*', ',', 'g');
  if v ~ '^(AC|AL|AP|AM|BA|CE|DF|ES|GO|MA|MT|MS|MG|PA|PB|PR|PE|PI|RJ|RN|RS|RO|RR|SC|SP|SE|TO)(,(AC|AL|AP|AM|BA|CE|DF|ES|GO|MA|MT|MS|MG|PA|PB|PR|PE|PI|RJ|RN|RS|RO|RR|SC|SP|SE|TO))*$' then
    return (select string_agg(u, ',' order by u) from (select distinct u from unnest(string_to_array(v, ',')) u) x);
  end if;
  return null;
end $$;

-- ============================================================================
-- 3. oe_elegibilidade_evidencia · múltiplas evidências, sem CASCADE
-- ============================================================================
create table if not exists public.oe_elegibilidade_evidencia (
  id               uuid primary key default gen_random_uuid(),
  elegibilidade_id uuid not null references public.oe_elegibilidade(id) on delete restrict,
  documento_id     uuid references public.oe_documento(id) on delete restrict,
  versao           text,
  item             text,
  pagina           text,
  url              text,
  trecho           text,
  divergente       boolean not null default false,
  created_at       timestamptz not null default now(),

  -- [REV3-08] evidência sem origem e sem texto contava como "evidência oficial"
  constraint oe_eleg_evid_origem_ok check (
    documento_id is not null or coalesce(btrim(url),'') <> ''),
  constraint oe_eleg_evid_trecho_ok check (coalesce(btrim(trecho),'') <> '')
);
revoke all on public.oe_elegibilidade_evidencia from public, anon, authenticated, service_role;
grant select, insert on public.oe_elegibilidade_evidencia to authenticated, service_role;
alter table public.oe_elegibilidade_evidencia enable row level security;
drop policy if exists oe_eleg_evid_leitura on public.oe_elegibilidade_evidencia;
create policy oe_eleg_evid_leitura on public.oe_elegibilidade_evidencia for select to authenticated
  using(exists(select 1 from public.oe_elegibilidade g where g.id=oe_elegibilidade_evidencia.elegibilidade_id));
drop policy if exists oe_eleg_evid_curadoria on public.oe_elegibilidade_evidencia;
create policy oe_eleg_evid_curadoria on public.oe_elegibilidade_evidencia for insert to authenticated with check(public.oe_is_curador());

-- [RF-03][RF-04] a que aspecto da classificação a evidência corresponde
alter table public.oe_elegibilidade_evidencia add column if not exists aspecto text not null default 'elegibilidade';
alter table public.oe_elegibilidade_evidencia drop constraint if exists oe_eleg_evid_aspecto_ok;
alter table public.oe_elegibilidade_evidencia add constraint oe_eleg_evid_aspecto_ok check (
  aspecto in ('elegibilidade','territorio','condicao','identificacao'));
comment on column public.oe_elegibilidade_evidencia.aspecto is
  'elegibilidade (padrao), territorio, condicao ou identificacao: o que este trecho comprova.';
create index if not exists oe_eleg_evid_eleg_idx on public.oe_elegibilidade_evidencia (elegibilidade_id);
create index if not exists oe_eleg_evid_doc_idx  on public.oe_elegibilidade_evidencia (documento_id);

-- [REV3-09] o comentário da revisão 2 dizia que este trecho é o resumo de 200 caracteres.
-- O contrato (9.3) pede o trecho oficial INTEGRAL pertinente. O limite de 200 vale só para
-- oe_extracao.trecho_origem (check existente em produção). Aqui não há limite.
comment on table public.oe_elegibilidade_evidencia is
  'Evidencias de uma classificacao. ON DELETE RESTRICT de proposito: evidencia nao se apaga. '
  'trecho guarda o texto oficial integral pertinente (sem limite); documento_id, item, pagina e '
  'url permitem abrir o documento oficial no ponto exato.';

-- ============================================================================
-- 4. Validações
-- ============================================================================

-- 4.1 [REV3-10] Proteção da curadoria humana no banco.
--   · confirmar exige curador autenticado; o carimbo é do banco, não de quem escreve
--   · classificação confirmada só é alterada pela curadoria (ou manutenção no SQL Editor)
--   · a identidade (edital × tipo × papel × natureza) não muda depois de criada
--   Sem isto, qualquer chave service_role gravava status=confirmado com o uuid de um humano,
--   e o papel do coletor podia trocar o estado de uma linha já confirmada.
create or replace function public.oe_eleg_protege_curadoria() returns trigger
language plpgsql set search_path = public as $$
declare
  v_uid   uuid    := auth.uid();
  v_cur   boolean := coalesce(public.oe_is_curador(), false);
  -- [RF-01] dentro das funções de decisão (SECURITY DEFINER) o papel corrente é o dono delas;
  -- pela API o papel é authenticated / service_role. Manutenção = SQL Editor, sem usuário.
  v_interno boolean := current_user in ('postgres','supabase_admin');
  v_fluxo   boolean;
  v_manut   boolean;
begin
  v_fluxo := v_interno and v_uid is not null and v_cur;
  v_manut := v_interno and v_uid is null;
  -- [V2.2-01] combinação juridicamente inexistente: bloqueada para todos, inclusive manutenção
  if new.tipo_participante = 'ict' and new.natureza = 'privada_com_fins_lucrativos' then
    raise exception 'Combinacao invalida: ICT nao pode ser privada com fins lucrativos (Lei 10.973/2004, art. 2, V: ICT e entidade publica ou privada sem fins lucrativos).'
      using errcode = '23514',
            hint = 'Se o documento trata de empresa, use tipo_participante = empresa. Se a nomenclatura for ambigua ou estrangeira, proponha ICT com natureza = nao_informado e mantenha o trecho original na evidencia para revisao humana.';
  end if;
  -- [V2.2-02] natureza desconhecida de ICT é pendência: fica como proposta, nunca confirmada
  if new.status = 'confirmado' and new.tipo_participante = 'ict'
     and new.natureza not in ('publica','privada_sem_fins_lucrativos') then
    raise exception 'ICT com natureza desconhecida e pendencia de revisao e nao pode ser confirmada. Classifique como publica ou privada sem fins lucrativos, conforme o documento.'
      using errcode = '23514';
  end if;

  -- [FA-02] "análise pendente" é ausência de classificação: não há o que confirmar
  if new.status = 'confirmado' and new.estado = 'pendente_analise' then
    raise exception 'Analise pendente nao e uma classificacao e nao pode ser confirmada. Defina o estado conforme o documento ou rejeite a proposta.'
      using errcode = '23514';
  end if;

  if tg_op = 'UPDATE' then
    if (new.edital_id, new.tipo_participante, new.papel, new.natureza)
       is distinct from (old.edital_id, old.tipo_participante, old.papel, old.natureza) then
      raise exception 'A identidade da classificacao (edital, tipo, papel, natureza) nao pode ser alterada.'
        using errcode = '23514';
    end if;
    if old.status = 'confirmado' and not (v_fluxo or v_manut) then
      raise exception 'Classificacao confirmada so e alterada por decisao humana registrada, nunca por gravacao direta nem pela coleta.'
        using errcode = '42501';
    end if;
  end if;

  if new.status = 'confirmado' then
    if tg_op = 'INSERT'
       or old.status <> 'confirmado'
       or (new.forma, new.estado, new.condicao, new.territorio, new.territorio_declarado, new.identificacao, new.condicoes_aplicaveis)
          is distinct from (old.forma, old.estado, old.condicao, old.territorio, old.territorio_declarado, old.identificacao, old.condicoes_aplicaveis) then
      if not v_fluxo then
        raise exception 'Somente a curadoria humana autenticada confirma uma classificacao, e somente pelo fluxo de decisao (oe_eleg_decidir).'
          using errcode = '42501';
      end if;
      new.confirmado_por := v_uid;
      new.confirmado_em  := now();
    else
      new.confirmado_por := old.confirmado_por;
      new.confirmado_em  := old.confirmado_em;
    end if;
  else
    new.confirmado_por := null;
    new.confirmado_em  := null;
  end if;

  new.updated_at := now();
  return new;
end $$;

drop trigger if exists oe_eleg_protege_curadoria_trg on public.oe_elegibilidade;
create trigger oe_eleg_protege_curadoria_trg
  before insert or update on public.oe_elegibilidade
  for each row execute function public.oe_eleg_protege_curadoria();

-- 4.2 Evidência pertence ao mesmo edital da classificação  [REV3-11]
create or replace function public.oe_eleg_evid_mesmo_edital() returns trigger
language plpgsql set search_path = public as $$
declare v_eleg uuid; v_doc uuid;
begin
  if new.documento_id is null then return new; end if;
  select edital_id into v_eleg from public.oe_elegibilidade where id = new.elegibilidade_id;
  select edital_id into v_doc  from public.oe_documento     where id = new.documento_id;
  if v_eleg is distinct from v_doc then
    raise exception 'O documento da evidencia pertence a outro edital.' using errcode = '23514';
  end if;
  return new;
end $$;

drop trigger if exists oe_eleg_evid_mesmo_edital_trg on public.oe_elegibilidade_evidencia;
create trigger oe_eleg_evid_mesmo_edital_trg
  before insert or update on public.oe_elegibilidade_evidencia
  for each row execute function public.oe_eleg_evid_mesmo_edital();

-- 4.2b [RF-02] Classificação confirmada não recebe, perde nem troca evidência fora de uma decisão
--   humana. Vale para a chave atual do coletor (service_role) e para o papel da fase C.
--   O "for share" espera uma decisão em andamento sobre a mesma classificação terminar.
create or replace function public.oe_eleg_evid_protege() returns trigger
language plpgsql set search_path = public as $$
declare v_st text; v_id uuid;
begin
  if current_user in ('postgres','supabase_admin') then
    if tg_op = 'DELETE' then return old; else return new; end if;
  end if;
  foreach v_id in array (case tg_op when 'INSERT' then array[new.elegibilidade_id]
                                    when 'DELETE' then array[old.elegibilidade_id]
                                    else array[old.elegibilidade_id, new.elegibilidade_id] end) loop
    select status into v_st from public.oe_elegibilidade where id = v_id for share;
    -- FOR SHARE também aplica a política de UPDATE: na fase C ela só deixa travar propostas.
    -- Depois de esperar a trava, releia pela política de SELECT; confirmado não pode virar
    -- "invisível" para esta validação e assim deixar passar uma evidência da coleta.
    select status into v_st from public.oe_elegibilidade where id = v_id;
    if v_st is null then
      raise exception 'Classificacao nao encontrada ou sem permissao para juntar evidencia.' using errcode='42501';
    end if;
    if v_st = 'confirmado' then
      raise exception 'Classificacao confirmada pela curadoria: evidencia so entra por decisao humana (oe_eleg_decidir).'
        using errcode = '42501';
    end if;
  end loop;
  if tg_op = 'DELETE' then return old; else return new; end if;
end $$;

drop trigger if exists oe_eleg_evid_protege_trg on public.oe_elegibilidade_evidencia;
create trigger oe_eleg_evid_protege_trg
  before insert or update or delete on public.oe_elegibilidade_evidencia
  for each row execute function public.oe_eleg_evid_protege();

-- 4.3 Evidência mínima e conflito com duas evidências divergentes (DEFERRED: rodam no COMMIT)
--   [REV3-12] search_path fixo; valida a classificação antiga e a nova quando a evidência
--   muda de dono; as duas evidências divergentes precisam vir de origens distintas.
create or replace function public.oe_eleg_confere(_id uuid) returns void
language plpgsql set search_path = public as $$
declare v_estado text; v_tipo text; v_nat text; v_status text; v_terr text; v_tot int; v_div int; v_tev int;
begin
  select estado, tipo_participante, natureza, status, territorio into v_estado, v_tipo, v_nat, v_status, v_terr
    from public.oe_elegibilidade where id = _id;
  if v_estado is null then return; end if;

  -- [RF-03] evidência de território comprova território, não elegibilidade: conta à parte
  select count(*) filter (where aspecto <> 'territorio'),
         count(distinct coalesce(documento_id::text, url, '') || '|' || coalesce(item,'') || '|' || coalesce(pagina,''))
           filter (where divergente),
         count(*) filter (where aspecto = 'territorio')
    into v_tot, v_div, v_tev
    from public.oe_elegibilidade_evidencia where elegibilidade_id = _id;

  if v_estado = 'conflito_documental' and v_div < 2 then
    raise exception 'Elegibilidade % esta em conflito_documental com % evidencia(s) divergente(s) de origens distintas; sao exigidas 2.',
                    _id, v_div using errcode = '23514';
  end if;
  -- [V2.2-05] incompatibilidade jurídica também exige o trecho que estabelece a categoria exigida
  if v_estado in ('permitido','proibido','condicionado','incompativel_juridicamente') and v_tot < 1 then
    raise exception 'Elegibilidade % esta como % e nao tem nenhuma evidencia oficial.', _id, v_estado
      using errcode = '23514';
  end if;
  -- [V2.2-03] empresa é privada com fins lucrativos por padrão; definição diversa (empresa
  -- pública, por exemplo) só é confirmada com o trecho do documento que a estabelece
  if v_status = 'confirmado' and v_tipo = 'empresa' and v_nat <> 'privada_com_fins_lucrativos' and v_tot < 1 then
    raise exception 'Elegibilidade %: empresa com natureza % diverge do padrao (privada com fins lucrativos) e so pode ser confirmada com evidencia expressa do documento.', _id, v_nat
      using errcode = '23514';
  end if;
  -- [RF-03] território preenchido em classificação confirmada exige evidência explícita própria
  if v_status = 'confirmado' and v_terr is not null and v_tev < 1 then
    raise exception 'Elegibilidade %: territorio "%" sem evidencia explicita (aspecto = territorio). Sem ela o territorio fica vazio, que significa desconhecido.', _id, v_terr
      using errcode = '23514';
  end if;
  if v_status = 'confirmado' and v_terr = 'nacional' and not exists (
    select 1 from public.oe_elegibilidade_evidencia e where e.elegibilidade_id=_id and aspecto='territorio'
      and trecho ~* '(abrang[eê]ncia nacional|todo (o )?(territ[oó]rio nacional|brasil)|qualquer (uf|unidade da federa[cç][aã]o|estado)|todas (as )?(ufs|unidades da federa[cç][aã]o|estados))') then
    raise exception 'Elegibilidade %: nenhuma evidencia declara abrangencia nacional ou participacao de qualquer UF.',_id using errcode='23514';
  end if;
  -- [RF-04] "outra" confirmada mantém a evidência que a identifica
  if v_status = 'confirmado' and v_tipo = 'outra' and v_tot < 1 then
    raise exception 'Elegibilidade %: participante "outra" confirmado sem nenhuma evidencia.', _id
      using errcode = '23514';
  end if;
end $$;

create or replace function public.oe_eleg_valida_evidencias() returns trigger
language plpgsql set search_path = public as $$
begin
  if tg_op in ('UPDATE','DELETE') then perform public.oe_eleg_confere(old.elegibilidade_id); end if;
  if tg_op in ('INSERT','UPDATE') then perform public.oe_eleg_confere(new.elegibilidade_id); end if;
  return null;
end $$;

drop trigger if exists oe_eleg_evid_trg on public.oe_elegibilidade_evidencia;
create constraint trigger oe_eleg_evid_trg
  after insert or update or delete on public.oe_elegibilidade_evidencia
  deferrable initially deferred
  for each row execute function public.oe_eleg_valida_evidencias();

create or replace function public.oe_eleg_valida_estado() returns trigger
language plpgsql set search_path = public as $$
begin
  perform public.oe_eleg_confere(new.id);
  return null;
end $$;

drop trigger if exists oe_eleg_estado_trg on public.oe_elegibilidade;
create constraint trigger oe_eleg_estado_trg
  after insert or update on public.oe_elegibilidade
  deferrable initially deferred
  for each row execute function public.oe_eleg_valida_estado();

-- 4.4 [REV3-13] Histórico: quem executou, separado de quem aprovou.
--   confirmado_por guarda só a última aprovação. Sem histórico, editar ou rejeitar apaga a
--   versão anterior, e o contrato (5.5 e 6.2) pede preservação. Tabela só de inserção,
--   preenchida pelo banco. Objeto novo, aditivo; não muda nenhum nome existente.
create table if not exists public.oe_elegibilidade_historico (
  id               uuid primary key default gen_random_uuid(),
  elegibilidade_id uuid not null references public.oe_elegibilidade(id) on delete restrict,
  edital_id        uuid not null,
  operacao         text not null check (operacao in ('criacao','alteracao')),
  anterior         jsonb,
  novo             jsonb not null,
  executado_por    uuid,          -- auth.uid() de quem gravou; nulo quando foi o agente
  executado_papel  text not null, -- papel do banco que gravou (authenticated, service_role, operon_coletor...)
  aprovado_por     uuid,          -- curador humano, quando a gravação é uma confirmação
  ocorrido_em      timestamptz not null default now()
);
revoke all on public.oe_elegibilidade_historico from public, anon, authenticated, service_role;
grant select on public.oe_elegibilidade_historico to authenticated, service_role;
alter table public.oe_elegibilidade_historico enable row level security;
drop policy if exists oe_eleg_hist_leitura on public.oe_elegibilidade_historico;
create policy oe_eleg_hist_leitura on public.oe_elegibilidade_historico for select to authenticated using(public.oe_is_curador());

create index if not exists oe_eleg_hist_eleg_idx on public.oe_elegibilidade_historico (elegibilidade_id, ocorrido_em desc);
create index if not exists oe_eleg_hist_edital_idx on public.oe_elegibilidade_historico (edital_id);

create or replace function public.oe_eleg_registra_historico() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' and to_jsonb(new) - 'updated_at' = to_jsonb(old) - 'updated_at' then
    return null;
  end if;
  insert into public.oe_elegibilidade_historico
    (elegibilidade_id, edital_id, operacao, anterior, novo, executado_por, executado_papel, aprovado_por)
  values
    (new.id, new.edital_id,
     case when tg_op = 'INSERT' then 'criacao' else 'alteracao' end,
     case when tg_op = 'UPDATE' then to_jsonb(old) end,
     to_jsonb(new), auth.uid(), coalesce(nullif(current_setting('role', true),'none'), session_user),
     case when new.status = 'confirmado' then new.confirmado_por end);
  return null;
end $$;
revoke all on function public.oe_eleg_registra_historico() from public, anon, authenticated;

drop trigger if exists oe_eleg_historico_trg on public.oe_elegibilidade;
create trigger oe_eleg_historico_trg
  after insert or update on public.oe_elegibilidade
  for each row execute function public.oe_eleg_registra_historico();

-- 4.5 [FA-01][RF-01] DECISÃO HUMANA ATÔMICA sobre uma proposta do coletor
--   O portal fala com o banco por chamadas independentes: gravar a classificação, depois as
--   evidências e depois marcar a proposta como revisada seriam gravações separadas, e uma
--   falha no meio deixaria a matriz pela metade. As funções abaixo fazem tudo em UMA transação:
--     proposta de oe_extracao (pendente)  ->  classificação confirmada + N evidências
--                                         ->  proposta marcada aprovado / editado / descartado
--                                         ->  registro da decisão (quem, quando, motivo, retrato)
--   Ou grava tudo, ou não grava nada.
--   [RF-01] As funções rodam como dono (SECURITY DEFINER) e conferem, elas mesmas, que quem
--   chama é curador autenticado. Fora delas, o banco recusa: confirmar classificação, juntar
--   evidência a classificação confirmada, marcar proposta como revisada e escrever no registro
--   de decisões. Assim a decisão não tem atalho pela API direta.
--   Nenhum nome do contrato muda; tabela e funções são objetos novos e aditivos.
create table if not exists public.oe_proposta_decisao (
  id               uuid primary key default gen_random_uuid(),
  campo            text not null check (campo in ('elegibilidade_participante','contrapartida_estruturada')),
  -- sem FK: é um retrato. Não pode impedir a coleta nem sumir por cascata com a proposta.
  extracao_id      uuid not null,
  edital_id        uuid not null references public.oe_edital(id) on delete restrict,
  elegibilidade_id uuid references public.oe_elegibilidade(id) on delete restrict,
  decisao          text not null check (decisao in ('aprovar','corrigir','rejeitar')),
  motivo           text,
  proposta         jsonb not null,   -- a linha de oe_extracao como estava ao ser decidida
  resultado        jsonb,            -- o que a curadoria confirmou (nulo na rejeição)
  evidencias       jsonb,            -- as evidências desta decisão
  decidido_por     uuid not null,    -- carimbado pelo banco (auth.uid()), nunca informado
  decidido_em      timestamptz not null default now(),
  constraint oe_proposta_decisao_uma_por_proposta unique (extracao_id),
  constraint oe_proposta_decisao_alvo_ok check (
       (campo = 'elegibilidade_participante' and (decisao = 'rejeitar') = (elegibilidade_id is null))
    or (campo = 'contrapartida_estruturada' and elegibilidade_id is null)),
  constraint oe_proposta_decisao_resultado_ok check ((decisao = 'rejeitar') = (resultado is null)),
  constraint oe_proposta_decisao_motivo_ok check (
    decisao = 'aprovar' or char_length(btrim(coalesce(motivo,''))) >= 10)
);
revoke all on public.oe_proposta_decisao from public, anon, authenticated, service_role;
grant select on public.oe_proposta_decisao to authenticated, service_role;
alter table public.oe_proposta_decisao enable row level security;
drop policy if exists oe_proposta_decisao_leitura on public.oe_proposta_decisao;
create policy oe_proposta_decisao_leitura on public.oe_proposta_decisao for select to authenticated using(public.oe_is_curador());

create index if not exists oe_proposta_decisao_edital_idx on public.oe_proposta_decisao (edital_id);
create index if not exists oe_proposta_decisao_eleg_idx   on public.oe_proposta_decisao (elegibilidade_id);
comment on table public.oe_proposta_decisao is
  'Decisao humana sobre cada proposta do coletor em oe_extracao (elegibilidade_participante e '
  'contrapartida_estruturada): aprovar, corrigir ou rejeitar. So insercao, feita por '
  'oe_eleg_decidir / oe_contrapartida_decidir na mesma transacao da decisao. decidido_por e '
  'decidido_em sao carimbados pelo banco. Guarda o retrato da proposta original e o resultado. '
  'Nao e estrutura publicada: e trilha de auditoria.';

create or replace function public.oe_proposta_decisao_protege() returns trigger
language plpgsql set search_path = public as $$
declare v_uid uuid := auth.uid(); v_interno boolean := current_user in ('postgres','supabase_admin');
begin
  if tg_op <> 'INSERT' then
    if v_interno and v_uid is null then   -- manutenção no SQL Editor (reversão)
      if tg_op = 'DELETE' then return old; else return new; end if;
    end if;
    raise exception 'O registro de decisao nao e alterado nem apagado.' using errcode = '42501';
  end if;
  if not v_interno or v_uid is null or not coalesce(public.oe_is_curador(), false) then
    raise exception 'O registro de decisao so e gravado pela propria decisao (oe_eleg_decidir / oe_contrapartida_decidir).'
      using errcode = '42501';
  end if;
  new.decidido_por := v_uid;
  new.decidido_em  := now();
  return new;
end $$;

drop trigger if exists oe_proposta_decisao_protege_trg on public.oe_proposta_decisao;
create trigger oe_proposta_decisao_protege_trg
  before insert or update or delete on public.oe_proposta_decisao
  for each row execute function public.oe_proposta_decisao_protege();

-- 4.6 [RF-01] oe_extracao: proposta de elegibilidade_participante ou contrapartida_estruturada só
--   muda de "pendente" dentro do fluxo de decisão, e depois de decidida não é alterada nem apagada.
--   Os triggers têm cláusula WHEN: não disparam para nenhum outro campo. Proposta pendente
--   continua sendo criada, enriquecida e apagada pelo coletor como hoje.
create or replace function public.oe_extracao_protege_decisao() returns trigger
language plpgsql set search_path = public as $$
declare
  v_uid     uuid    := auth.uid();
  v_interno boolean := current_user in ('postgres','supabase_admin');
  v_manut   boolean;
  v_fluxo   boolean;
  c_prot    constant text[] := array['elegibilidade_participante','contrapartida_estruturada'];
  v_ant     jsonb;
begin
  v_manut := v_interno and v_uid is null;
  v_fluxo := v_interno and v_uid is not null and coalesce(public.oe_is_curador(), false);

  -- [RF-05] histórico superado não é reaberto pelo coletor nem pela curadoria, nem se apaga
  -- para recriar a mesma proposta sem a marca de superação.
  if tg_op in ('UPDATE','DELETE') and old.campo='contrapartida_estruturada' and not v_manut then
    begin v_ant := old.valor::jsonb; exception when others then v_ant := null; end;
    if v_ant->>'superado' = 'true' then
      raise exception 'Proposta superada e historico imutavel: revise a sucessora, nao reabra nem apague esta proposta.' using errcode='42501';
    end if;
  end if;

  if tg_op in ('UPDATE','DELETE') and old.campo = any (c_prot) and old.status <> 'pendente' and not v_manut then
    raise exception 'Proposta ja decidida pela curadoria (%): nao pode ser alterada nem apagada.', old.status
      using errcode = '42501';
  end if;
  if tg_op = 'DELETE' then return old; end if;

  if new.campo = any (c_prot)
     and (new.status <> 'pendente' or new.revisado_por is not null or new.revisado_em is not null) then
    if v_manut then return new; end if;
    if not v_fluxo then
      raise exception 'Decisao sobre proposta de % so pelo fluxo atomico de decisao (oe_eleg_decidir / oe_contrapartida_decidir).', new.campo
        using errcode = '42501';
    end if;
    if new.status = 'pendente' or new.revisado_por is distinct from v_uid or new.revisado_em is null then
      raise exception 'Revisao inconsistente: status, revisor e data devem ser os da propria decisao.'
        using errcode = '23514';
    end if;
  end if;
  return new;
end $$;

drop trigger if exists oe_extracao_protege_decisao_ins on public.oe_extracao;
create trigger oe_extracao_protege_decisao_ins
  before insert on public.oe_extracao for each row
  when (new.campo in ('elegibilidade_participante','contrapartida_estruturada'))
  execute function public.oe_extracao_protege_decisao();
drop trigger if exists oe_extracao_protege_decisao_upd on public.oe_extracao;
create trigger oe_extracao_protege_decisao_upd
  before update on public.oe_extracao for each row
  when (old.campo in ('elegibilidade_participante','contrapartida_estruturada')
     or new.campo in ('elegibilidade_participante','contrapartida_estruturada'))
  execute function public.oe_extracao_protege_decisao();
drop trigger if exists oe_extracao_protege_decisao_del on public.oe_extracao;
create trigger oe_extracao_protege_decisao_del
  before delete on public.oe_extracao for each row
  when (old.campo in ('elegibilidade_participante','contrapartida_estruturada'))
  execute function public.oe_extracao_protege_decisao();

-- Segunda barreira, no COMMIT: proposta revisada sem registro de decisão correspondente não fica.
create or replace function public.oe_extracao_confere_decisao() returns trigger
language plpgsql set search_path = public as $$
begin
  if current_user in ('postgres','supabase_admin') and auth.uid() is null then return null; end if;
  if not exists (select 1 from public.oe_proposta_decisao d
                  where d.extracao_id = new.id and d.campo = new.campo and d.decidido_por = new.revisado_por
                    and new.status = case d.decisao when 'aprovar' then 'aprovado'
                                                    when 'corrigir' then 'editado' else 'descartado' end) then
    raise exception 'Proposta % revisada sem registro de decisao correspondente.', new.id using errcode = '23514';
  end if;
  return null;
end $$;

drop trigger if exists oe_extracao_confere_decisao_trg on public.oe_extracao;
create constraint trigger oe_extracao_confere_decisao_trg
  after insert or update on public.oe_extracao
  deferrable initially deferred for each row
  when (new.campo in ('elegibilidade_participante','contrapartida_estruturada') and new.status <> 'pendente')
  execute function public.oe_extracao_confere_decisao();

-- 4.7 Decisão sobre proposta de ELEGIBILIDADE
-- _classificacao (só em "corrigir"): as chaves informadas substituem as da proposta; as demais
--     (condicao, condicoes_aplicaveis, identificacao/observacao, territorio declarado) são mantidas.
--     Chaves: tipo_participante, papel, natureza, estado, forma, condicao, condicoes_aplicaveis,
--     territorio, territorio_declarado, identificacao, papel_conferido, manter_evidencia_proposta.
-- _evidencias: [{aspecto, documento_id, versao, item, pagina, url, trecho, divergente}, ...]
--     aspecto: elegibilidade (padrão), territorio, condicao ou identificacao.
--     A evidência da própria proposta entra sempre (em "corrigir", a curadoria pode dispensá-la
--     com manter_evidencia_proposta = false); as informadas são acrescentadas.
-- _previas_conferidas: quantas evidências já juntadas pelo coletor à classificação proposta a
--     curadoria declara ter conferido. Tem de ser igual ao número existente.
drop function if exists public.oe_eleg_decidir(uuid, text, jsonb, jsonb, text);
create or replace function public.oe_eleg_decidir(
  _extracao_id uuid, _decisao text, _classificacao jsonb default null,
  _evidencias jsonb default null, _motivo text default null, _previas_conferidas int default null)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_uid    uuid := auth.uid();
  p        public.oe_extracao%rowtype;
  v_prop   jsonb;
  c        jsonb;
  v_evs    jsonb := '[]'::jsonb;
  v_prev   jsonb := '[]'::jsonb;
  ev       jsonb;
  v_id     uuid;
  v_st     text;
  v_doc    uuid;
  v_trecho text;
  v_n      int := 0;
  v_nprev  int := 0;
  v_tipo text; v_papel text; v_nat text; v_estado text; v_forma text; v_cond text; v_ident text;
  v_terr text; v_terr_decl text; v_terr_bruto text; v_terr_expl boolean := false; v_terr_sem_ev boolean := false;
  v_conds  jsonb;
  v_motivo text := nullif(btrim(coalesce(_motivo,'')), '');
  v_novo   text;
  v_res    jsonb;
begin
  if v_uid is null or not coalesce(public.oe_is_curador(), false) then
    raise exception 'Somente a curadoria humana autenticada decide uma proposta.' using errcode = '42501';
  end if;
  if _decisao is null or _decisao not in ('aprovar','corrigir','rejeitar') then
    raise exception 'Decisao invalida: use aprovar, corrigir ou rejeitar.' using errcode = '22023';
  end if;

  select * into p from public.oe_extracao where id = _extracao_id for update;
  if not found then
    raise exception 'Proposta nao encontrada.' using errcode = 'P0002';
  end if;
  if p.campo <> 'elegibilidade_participante' or p.edital_id is null then
    raise exception 'Esta funcao decide apenas propostas de elegibilidade_participante vinculadas a um edital.'
      using errcode = '22023';
  end if;
  if p.status <> 'pendente' then
    raise exception 'Proposta ja revisada (status %): uma proposta e decidida uma unica vez.', p.status
      using errcode = 'PT409';
  end if;
  if _decisao in ('corrigir','rejeitar') and char_length(coalesce(v_motivo,'')) < 10 then
    raise exception 'Informe o motivo da decisao (ao menos 10 caracteres).' using errcode = '22023';
  end if;

  begin v_prop := p.valor::jsonb; exception when others then v_prop := null; end;
  if jsonb_typeof(v_prop) is distinct from 'object' then v_prop := null; end if;

  -- ------------------------------------------------------------------ rejeitar
  if _decisao = 'rejeitar' then
    update public.oe_extracao set status = 'descartado', revisado_por = v_uid, revisado_em = now()
     where id = p.id;
    insert into public.oe_proposta_decisao (campo, extracao_id, edital_id, decisao, motivo, proposta)
    values (p.campo, p.id, p.edital_id, 'rejeitar', v_motivo, to_jsonb(p));
    return jsonb_build_object('decisao','rejeitar','status_proposta','descartado',
                              'elegibilidade_id',null,'evidencias',0);
  end if;

  -- ------------------------------------------------------- aprovar ou corrigir
  if _decisao = 'aprovar' then
    if v_prop is null then
      raise exception 'Proposta ilegivel: nao pode ser aprovada como veio. Use corrigir ou rejeitar.'
        using errcode = '22023';
    end if;
    if _classificacao is not null then
      raise exception 'Aprovar grava a proposta como veio. Para mudar qualquer campo, use corrigir.'
        using errcode = '22023';
    end if;
    if coalesce(v_prop->>'pendencia','') ~* 'papel' then
      raise exception 'Papel nao confirmado no documento: classificacao sem papel confirmado nao entra na matriz definitiva. Use corrigir, declarando a conferencia, ou rejeite.'
        using errcode = '23514';
    end if;
    c := v_prop;
  else
    if jsonb_typeof(_classificacao) is distinct from 'object' then
      raise exception 'Corrigir exige a classificacao informada pela curadoria.' using errcode = '22023';
    end if;
    -- [RF-04] o que a curadoria não mudou continua como estava na proposta
    c := coalesce(v_prop, '{}'::jsonb) || _classificacao;
    if coalesce(v_prop->>'pendencia','') ~* 'papel' and c->>'papel_conferido' is distinct from 'true' then
      raise exception 'Papel nao confirmado no documento: declare a conferencia do papel (papel_conferido) para corrigir esta proposta.'
        using errcode = '23514';
    end if;
  end if;

  v_tipo   := nullif(btrim(coalesce(c->>'tipo_participante','')), '');
  v_papel  := nullif(btrim(coalesce(c->>'papel','')), '');
  v_nat    := nullif(btrim(coalesce(c->>'natureza','')), '');
  v_estado := nullif(btrim(coalesce(c->>'estado','')), '');
  v_forma  := nullif(btrim(coalesce(c->>'forma','')), '');
  v_cond   := nullif(btrim(coalesce(c->>'condicao','')), '');
  v_ident  := coalesce(nullif(btrim(coalesce(c->>'identificacao','')), ''),
                       nullif(btrim(coalesce(c->>'observacao','')), ''));
  v_conds  := c->'condicoes_aplicaveis';
  if jsonb_typeof(v_conds) = 'null' then v_conds := null; end if;
  if v_conds is not null and jsonb_typeof(v_conds) <> 'array' then
    raise exception 'condicoes_aplicaveis deve ser uma lista.' using errcode = '22023';
  end if;

  if v_tipo is null or v_papel is null or v_nat is null or v_estado is null then
    raise exception 'Classificacao incompleta: tipo, papel, natureza e estado sao obrigatorios.'
      using errcode = '22023';
  end if;
  if v_tipo not in ('pesquisador','ict') and v_nat = 'nao_informado'
     and v_estado in ('permitido','condicionado','proibido','incompativel_juridicamente') then
    raise exception 'Natureza juridica nao confirmada: informe a natureza que o documento declara.'
      using errcode = '23514';
  end if;
  if v_tipo = 'outra' and v_ident is null then
    raise exception 'Tipo "outra" exige a identificacao explicita de quem e o participante.'
      using errcode = '23514';
  end if;
  if v_tipo <> 'outra' then v_ident := null; end if;   -- identificação só faz parte da chave de "outra"

  -- ------------------------------------------------------------- evidências
  if _decisao = 'aprovar' or c->>'manter_evidencia_proposta' is distinct from 'false' then
    v_doc := p.documento_id;
    if v_doc is null and v_prop is not null then
      begin
        select d.id into v_doc from public.oe_documento d
         where d.id = nullif(v_prop->>'documento_id','')::uuid and d.edital_id = p.edital_id;
      exception when others then v_doc := null;
      end;
    end if;
    v_trecho := coalesce(nullif(btrim(coalesce(v_prop->>'evidencia','')), ''), nullif(btrim(coalesce(p.trecho_origem,'')), ''));
    if v_trecho is not null then
      v_evs := jsonb_build_array(jsonb_build_object(
        'aspecto', 'elegibilidade', 'origem', 'proposta',
        'documento_id', v_doc, 'versao', v_prop #>> '{documento,versao}', 'item', v_prop->>'item',
        'pagina', coalesce(p.pagina::text, v_prop->>'pagina'),
        'url', coalesce(v_prop #>> '{documento,url}', p.url_origem),
        'trecho', v_trecho, 'divergente', false));
    end if;
    -- [RF-03] evidência de território trazida pela própria proposta (formato futuro do coletor)
    if jsonb_typeof(v_prop->'territorio_evidencia') = 'object'
       and btrim(coalesce(v_prop #>> '{territorio_evidencia,trecho}','')) <> '' then
      v_evs := v_evs || jsonb_build_array((v_prop->'territorio_evidencia')
                 || jsonb_build_object('aspecto', 'territorio', 'origem', 'proposta'));
    end if;
  end if;
  if _evidencias is not null then
    if jsonb_typeof(_evidencias) <> 'array' then
      raise exception '_evidencias deve ser uma lista.' using errcode = '22023';
    end if;
    v_evs := v_evs || _evidencias;
  end if;

  -- ------------------------------------------------------------- território [RF-03]
  --   vazio = desconhecido. Só vira "nacional" ou UF com evidência explícita (aspecto territorio).
  v_terr_decl := nullif(btrim(coalesce(c->>'territorio_declarado', v_prop->>'territorio', '')), '');
  if _decisao = 'corrigir' and _classificacao ? 'territorio' then
    v_terr_expl  := true;
    v_terr_bruto := nullif(btrim(coalesce(_classificacao->>'territorio','')), '');
    if v_terr_bruto is not null then
      v_terr := public.oe_territorio_normaliza(v_terr_bruto);
      if v_terr is null then
        raise exception 'Territorio "%" nao reconhecido: use "nacional", siglas de UF separadas por virgula ou deixe vazio (desconhecido).', v_terr_bruto
          using errcode = '22023';
      end if;
    end if;
  else
    v_terr := public.oe_territorio_normaliza(v_prop->>'territorio');
  end if;
  -- [RF-03] marcar qualquer trecho como "territorio" não basta para autorizar nacional.
  -- O trecho deve declarar abrangência nacional ou participação em qualquer UF. O banco
  -- valida essa declaração; a leitura contextual do documento continua sendo humana.
  if v_terr = 'nacional' and not exists (
       select 1 from jsonb_array_elements(v_evs) e
        where e->>'aspecto' = 'territorio' and e->>'trecho' ~* '(abrang[eê]ncia nacional|todo (o )?(territ[oó]rio nacional|brasil)|qualquer (uf|unidade da federa[cç][aã]o|estado)|todas (as )?(ufs|unidades da federa[cç][aã]o|estados))') then
    if v_terr_expl then
      raise exception 'O trecho nao declara abrangencia nacional nem participacao de qualquer UF. Nao autoriza territorio nacional.' using errcode='23514';
    end if;
    v_terr := null;
    v_terr_sem_ev := true;
  end if;
  if v_terr is not null and not exists (
       select 1 from jsonb_array_elements(v_evs) e
        where e->>'aspecto' = 'territorio' and btrim(coalesce(e->>'trecho','')) <> '') then
    if v_terr_expl then
      raise exception 'Territorio "%" so e gravado com evidencia explicita do documento (aspecto = territorio). Sem ela, deixe vazio: fica desconhecido.', v_terr
        using errcode = '23514';
    end if;
    v_terr := null;            -- a proposta declara, mas não comprova: permanece desconhecido
    v_terr_sem_ev := true;
  end if;

  -- ------------------------------------------------------------- matriz
  select id, status into v_id, v_st from public.oe_elegibilidade
   where edital_id = p.edital_id and tipo_participante = v_tipo and papel = v_papel and natureza = v_nat
     and lower(btrim(coalesce(identificacao,''))) = lower(btrim(coalesce(v_ident,'')))
   for update;
  if found then
    if v_st = 'confirmado' then
      raise exception 'Ja existe classificacao confirmada para este edital, tipo, papel e natureza. Uma classificacao confirmada nao e substituida por outra proposta.'
        using errcode = '23505';
    end if;
    -- [RF-02] evidências que o coletor juntou à classificação proposta só entram com conferência declarada
    select count(*), coalesce(jsonb_agg(to_jsonb(e) || jsonb_build_object('origem','previa_coletor') order by e.created_at, e.id), '[]'::jsonb)
      into v_nprev, v_prev
      from public.oe_elegibilidade_evidencia e where e.elegibilidade_id = v_id;
    if v_nprev > 0 and _previas_conferidas is distinct from v_nprev then
      raise exception 'Esta classificacao proposta ja tem % evidencia(s) juntada(s) pela coleta, ainda sem revisao humana. Confira-as e informe _previas_conferidas = % para decidir.', v_nprev, v_nprev
        using errcode = '23514';
    end if;
    update public.oe_elegibilidade
       set forma = v_forma, estado = v_estado, condicao = v_cond, condicoes_aplicaveis = v_conds,
           identificacao = v_ident, territorio = v_terr, territorio_declarado = v_terr_decl, status = 'confirmado'
     where id = v_id;
  else
    insert into public.oe_elegibilidade
      (edital_id, tipo_participante, papel, natureza, forma, estado, condicao, condicoes_aplicaveis,
       identificacao, territorio, territorio_declarado, status)
    values (p.edital_id, v_tipo, v_papel, v_nat, v_forma, v_estado, v_cond, v_conds,
            v_ident, v_terr, v_terr_decl, 'confirmado')
    returning id into v_id;
  end if;

  for ev in select * from jsonb_array_elements(v_evs) loop
    insert into public.oe_elegibilidade_evidencia
      (elegibilidade_id, aspecto, documento_id, versao, item, pagina, url, trecho, divergente)
    values (v_id, coalesce(nullif(ev->>'aspecto',''), 'elegibilidade'),
            nullif(ev->>'documento_id','')::uuid, nullif(ev->>'versao',''), nullif(ev->>'item',''),
            nullif(ev->>'pagina',''), nullif(ev->>'url',''), ev->>'trecho',
            coalesce((ev->>'divergente')::boolean, false));
    v_n := v_n + 1;
  end loop;

  -- valida agora (e de novo no COMMIT, pelos triggers DEFERRED): sem evidência, nada fica gravado
  perform public.oe_eleg_confere(v_id);

  v_novo := case _decisao when 'aprovar' then 'aprovado' else 'editado' end;
  update public.oe_extracao set status = v_novo, revisado_por = v_uid, revisado_em = now()
   where id = p.id;

  v_res := jsonb_build_object('tipo_participante', v_tipo, 'papel', v_papel, 'natureza', v_nat,
             'estado', v_estado, 'forma', v_forma, 'condicao', v_cond, 'condicoes_aplicaveis', v_conds,
             'identificacao', v_ident, 'territorio', v_terr, 'territorio_declarado', v_terr_decl,
             'territorio_sem_evidencia', v_terr_sem_ev, 'papel_conferido', c->>'papel_conferido',
             'previas_conferidas', v_nprev);
  insert into public.oe_proposta_decisao
    (campo, extracao_id, edital_id, elegibilidade_id, decisao, motivo, proposta, resultado, evidencias)
  values (p.campo, p.id, p.edital_id, v_id, _decisao, v_motivo, to_jsonb(p), v_res, v_prev || v_evs);

  return jsonb_build_object('decisao', _decisao, 'status_proposta', v_novo, 'elegibilidade_id', v_id,
                            'evidencias', v_n, 'evidencias_previas', v_nprev,
                            'territorio', v_terr, 'territorio_declarado', v_terr_decl,
                            'territorio_desconhecido_por_falta_de_evidencia', v_terr_sem_ev);
end $$;

comment on function public.oe_eleg_decidir(uuid, text, jsonb, jsonb, text, int) is
  'Decisao da curadoria humana sobre UMA proposta de elegibilidade do coletor, em uma unica '
  'transacao: classificacao confirmada + evidencias + revisao da proposta + registro da decisao. '
  'Unico caminho para confirmar classificacao.';

-- 4.8 [RF-05] Decisão sobre proposta de CONTRAPARTIDA ESTRUTURADA
--   Persistida no mecanismo que já existe em oe_extracao (status, revisado_por, revisado_em e,
--   na correção, valor), com registro em oe_proposta_decisao. Não cria estrutura publicada.
--   · proposta superada (histórico) não é revisada
--   · número desconhecido continua nulo: zero é recusado
--   · lacuna declarada (motivo_lacuna*, pendencia*) só sai se a correção trouxer a evidência nova
--   · é obrigatória ao menos uma evidência com documento real do próprio edital
--   _correcao (só em "corrigir"): as chaves informadas substituem as da proposta; as demais ficam.
create or replace function public.oe_contrapartida_decidir(
  _extracao_id uuid, _decisao text, _correcao jsonb default null,
  _motivo text default null, _conferido boolean default false)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_uid    uuid := auth.uid();
  p        public.oe_extracao%rowtype;
  v_orig   jsonb;
  v_res    jsonb;
  v_motivo text := nullif(btrim(coalesce(_motivo,'')), '');
  v_novo   text;
  k        text;
  ev       jsonb;
  v_evs    jsonb;
  v_evs0   jsonb;
  v_ok     int := 0;
  v_doc    uuid;
  v_lac    text[];
begin
  if v_uid is null or not coalesce(public.oe_is_curador(), false) then
    raise exception 'Somente a curadoria humana autenticada decide uma proposta.' using errcode = '42501';
  end if;
  if _decisao is null or _decisao not in ('aprovar','corrigir','rejeitar') then
    raise exception 'Decisao invalida: use aprovar, corrigir ou rejeitar.' using errcode = '22023';
  end if;

  select * into p from public.oe_extracao where id = _extracao_id for update;
  if not found then
    raise exception 'Proposta nao encontrada.' using errcode = 'P0002';
  end if;
  if p.campo <> 'contrapartida_estruturada' or p.edital_id is null then
    raise exception 'Esta funcao decide apenas propostas de contrapartida_estruturada vinculadas a um edital.'
      using errcode = '22023';
  end if;
  if p.status <> 'pendente' then
    raise exception 'Proposta ja revisada (status %): uma proposta e decidida uma unica vez.', p.status
      using errcode = 'PT409';
  end if;

  begin v_orig := p.valor::jsonb; exception when others then v_orig := null; end;
  if jsonb_typeof(v_orig) is distinct from 'object' then v_orig := null; end if;

  -- proposta superada é histórico: nenhuma decisão a reabre como vigente
  if v_orig->'superado' = 'true'::jsonb or v_orig->>'superado' = 'true' then
    raise exception 'Proposta superada (historico): nao pode ser revisada como vigente. Revise a proposta sucessora%.',
      coalesce(' ' || nullif(v_orig->>'sucessora_id',''), '') using errcode = 'PT409';
  end if;
  if _decisao in ('corrigir','rejeitar') and char_length(coalesce(v_motivo,'')) < 10 then
    raise exception 'Informe o motivo da decisao (ao menos 10 caracteres).' using errcode = '22023';
  end if;

  if _decisao = 'rejeitar' then
    update public.oe_extracao set status = 'descartado', revisado_por = v_uid, revisado_em = now()
     where id = p.id;
    insert into public.oe_proposta_decisao (campo, extracao_id, edital_id, decisao, motivo, proposta)
    values (p.campo, p.id, p.edital_id, 'rejeitar', v_motivo, to_jsonb(p));
    return jsonb_build_object('decisao','rejeitar','status_proposta','descartado');
  end if;

  if v_orig is null then
    raise exception 'Proposta ilegivel: so pode ser rejeitada.' using errcode = '22023';
  end if;
  if _conferido is not true then
    raise exception 'Confira os documentos e as pendencias antes de decidir (_conferido).' using errcode = '23514';
  end if;

  if _decisao = 'aprovar' then
    if _correcao is not null then
      raise exception 'Aprovar confirma a proposta como veio. Para mudar qualquer campo, use corrigir.'
        using errcode = '22023';
    end if;
    v_res := v_orig;
  else
    if jsonb_typeof(_correcao) is distinct from 'object' or _correcao = '{}'::jsonb then
      raise exception 'Corrigir exige a correcao informada pela curadoria.' using errcode = '22023';
    end if;
    foreach k in array array['superado','superado_em','sucessora_id','motivo_superacao','formato','edital'] loop
      if _correcao ? k then
        raise exception 'O campo "%" nao e alterado pela correcao.', k using errcode = '22023';
      end if;
    end loop;
    v_res := v_orig || _correcao;
  end if;

  if v_res->>'formato' is distinct from 'estruturado_v1' then
    raise exception 'Formato estruturado nao reconhecido: a proposta so pode ser rejeitada.' using errcode = '22023';
  end if;
  if coalesce(v_res->>'exigencia','') not in ('obrigatoria','dispensada','facultativa','nao_confirmada') then
    raise exception 'Exigencia fora do vocabulario (obrigatoria, dispensada, facultativa, nao_confirmada).'
      using errcode = '23514';
  end if;
  -- número desconhecido é nulo: nunca zero, nunca texto
  foreach k in array array['percentual','valor_minimo'] loop
    if v_res ? k and jsonb_typeof(v_res->k) <> 'null' then
      if jsonb_typeof(v_res->k) <> 'number' or (v_res->>k)::numeric <= 0 then
        raise exception '"%" deve ser um numero maior que zero ou ficar vazio (desconhecido). Zero nao representa ausencia.', k
          using errcode = '23514';
      end if;
    end if;
  end loop;

  v_evs  := case jsonb_typeof(v_res->'evidencias')  when 'array' then v_res->'evidencias'
                                                    when 'object' then jsonb_build_array(v_res->'evidencias') else '[]'::jsonb end;
  v_evs0 := case jsonb_typeof(v_orig->'evidencias') when 'array' then v_orig->'evidencias'
                                                    when 'object' then jsonb_build_array(v_orig->'evidencias') else '[]'::jsonb end;
  for ev in select * from jsonb_array_elements(v_evs) loop
    v_doc := null;
    begin
      v_doc := nullif(coalesce(ev->>'documento_id', v_res->>'documento_id', p.documento_id::text), '')::uuid;
    exception when others then
      raise exception 'Evidencia com documento_id invalido.' using errcode = '23514';
    end;
    if v_doc is not null and not exists (select 1 from public.oe_documento d where d.id = v_doc and d.edital_id = p.edital_id) then
      raise exception 'Evidencia aponta documento que nao pertence a este edital.' using errcode = '23514';
    end if;
    if v_doc is not null and btrim(coalesce(ev->>'trecho','')) <> '' then v_ok := v_ok + 1; end if;
  end loop;
  if v_ok < 1 then
    raise exception 'Falta evidencia com trecho e documento real vinculado ao edital.' using errcode = '23514';
  end if;

  -- lacunas declaradas são preservadas; só saem com a evidência nova que as resolve
  if _decisao = 'corrigir' then
    for k in select key from jsonb_each(v_orig) where key ~ '^(motivo_lacuna|pendencia)' loop
      if btrim(coalesce(v_orig->>k,'')) <> '' and btrim(coalesce(v_res->>k,'')) = '' then
        if k = 'motivo_lacuna_limites' then
          if jsonb_typeof(v_res->'limites_evidencia') is distinct from 'object'
             or btrim(coalesce(v_res #>> '{limites_evidencia,trecho}','')) = ''
             or not exists (select 1 from public.oe_documento d
                             where d.id::text = v_res #>> '{limites_evidencia,documento_id}' and d.edital_id = p.edital_id) then
            raise exception 'A lacuna dos limites so e retirada com a evidencia dos limites (trecho e documento do edital).'
              using errcode = '23514';
          end if;
        elsif jsonb_array_length(v_evs) <= jsonb_array_length(v_evs0) then
          raise exception 'A lacuna "%" so e retirada se a correcao acrescentar a evidencia que a resolve.', k
            using errcode = '23514';
        end if;
      end if;
    end loop;
  end if;
  select coalesce(array_agg(key order by key), '{}') into v_lac
    from jsonb_each(v_res) where key ~ '^(motivo_lacuna|pendencia)' and btrim(coalesce(v_res->>key,'')) <> '';

  v_novo := case _decisao when 'aprovar' then 'aprovado' else 'editado' end;
  if _decisao = 'aprovar' then
    update public.oe_extracao set status = v_novo, revisado_por = v_uid, revisado_em = now() where id = p.id;
  else
    -- mecanismo existente: a correção fica no próprio valor; o original fica no registro da decisão
    update public.oe_extracao set valor = v_res::text, status = v_novo, revisado_por = v_uid, revisado_em = now()
     where id = p.id;
  end if;

  insert into public.oe_proposta_decisao (campo, extracao_id, edital_id, decisao, motivo, proposta, resultado, evidencias)
  values (p.campo, p.id, p.edital_id, _decisao, v_motivo, to_jsonb(p), v_res, v_evs);

  return jsonb_build_object('decisao', _decisao, 'status_proposta', v_novo,
                            'evidencias', jsonb_array_length(v_evs), 'lacunas_preservadas', to_jsonb(v_lac));
end $$;

comment on function public.oe_contrapartida_decidir(uuid, text, jsonb, text, boolean) is
  'Decisao da curadoria humana sobre UMA proposta de contrapartida_estruturada, gravada no proprio '
  'oe_extracao (status, revisor, data e, na correcao, valor) com registro em oe_proposta_decisao. '
  'Proposta superada nao e revisada; nulos e lacunas sao preservados.';

-- ============================================================================
-- 5. Prazo estruturado em oe_rodada
--    ATENÇÃO DE COMPATIBILIDADE [REV3-14]: as telas e a API atuais tratam TODA linha de
--    oe_rodada como rodada de inscrição. Linhas de etapa (rodada_id preenchido) só podem
--    ser gravadas pelo Hermes depois que o ProjetoGO publicar a leitura que as separa.
--    As colunas novas são nulas nas 139 rodadas existentes: nada muda para elas.
-- ============================================================================
alter table public.oe_rodada add column if not exists etapa          text;
alter table public.oe_rodada add column if not exists data_oficial   date;   -- como declarado
alter table public.oe_rodada add column if not exists hora_declarada text;
alter table public.oe_rodada add column if not exists fuso_original  text;
alter table public.oe_rodada add column if not exists prazo_estado   text;
alter table public.oe_rodada add column if not exists rodada_id      uuid;   -- etapa -> rodada
alter table public.oe_rodada add column if not exists valor_reais    numeric;

comment on column public.oe_rodada.data_oficial is
  'Data como declarada na fonte, sem hora e sem conversao. O instante convertido fica em prazo_fim.';
comment on column public.oe_rodada.prazo_fim is
  'Instante convertido (timestamptz). Sem hora comprovada nao deve ser apresentado como horario.';
comment on column public.oe_rodada.rodada_id is
  'Preenchido apenas nas linhas de ETAPA: aponta a rodada (linha sem rodada_id) do mesmo edital. '
  'Cada etapa ocupa um valor proprio de ordem, por causa de unique (edital_id, ordem).';
comment on column public.oe_rodada.valor_reais is
  'Valor da rodada/chamada em reais, como declarado. Nao e valor confirmado pela curadoria e nao '
  'entra em somas. Ausencia e NULL, nunca zero. Valor por proposta continua em oe_extracao.';

create index if not exists oe_rodada_rodada_idx on public.oe_rodada (rodada_id);   -- [REV3-15]

do $$
declare c record;
begin
  if not exists (select 1 from pg_constraint where conrelid='public.oe_rodada'::regclass
                    and conname='oe_rodada_id_edital_uk') then
    alter table public.oe_rodada add constraint oe_rodada_id_edital_uk unique (id, edital_id);
  end if;
  if not exists (select 1 from pg_constraint where conrelid='public.oe_rodada'::regclass
                    and conname='oe_rodada_rodada_fk') then
    alter table public.oe_rodada
      add constraint oe_rodada_rodada_fk
      foreign key (rodada_id, edital_id) references public.oe_rodada (id, edital_id)
      on delete restrict;
  end if;

  -- checks nomeados, criados só se faltarem
  for c in select * from (values
    ('oe_rodada_prazo_estado_check',
     'check (prazo_estado is null or prazo_estado in (''confirmado'',''desconhecido'',''conflito_de_fuso''))'),
    ('oe_rodada_etapa_check',
     'check (etapa is null or etapa in (''submissao'',''julgamento'',''recurso'',''resultado_preliminar'',''resultado_final'',''contratacao''))'),
    -- [REV3-16] etapa sem tipo, etapa de si mesma, hora inventada e valor negativo
    ('oe_rodada_etapa_vinculo_check', 'check (rodada_id is null or (etapa is not null and rodada_id <> id))'),
    ('oe_rodada_hora_confirmada_check',
     'check (prazo_estado is distinct from ''confirmado'' or coalesce(btrim(hora_declarada),'''') <> '''')'),
    ('oe_rodada_hora_desconhecida_check',
     'check (prazo_estado is distinct from ''desconhecido'' or hora_declarada is null)'),
    ('oe_rodada_valor_check', 'check (valor_reais is null or valor_reais >= 0)')
  ) as t(nome, def) loop
    if not exists (select 1 from pg_constraint where conrelid='public.oe_rodada'::regclass and conname=c.nome) then
      execute format('alter table public.oe_rodada add constraint %I %s', c.nome, c.def);
    end if;
  end loop;
end $$;

-- [REV3-17] etapa aponta para rodada, nunca para outra etapa
create or replace function public.oe_rodada_valida_etapa() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.rodada_id is not null and exists
     (select 1 from public.oe_rodada p where p.id = new.rodada_id and p.rodada_id is not null) then
    raise exception 'Etapa deve apontar para uma rodada, nao para outra etapa.' using errcode = '23514';
  end if;
  if new.rodada_id is not null and exists
     (select 1 from public.oe_rodada f where f.rodada_id = new.id) then
    raise exception 'Uma rodada que ja tem etapas nao pode virar etapa.' using errcode = '23514';
  end if;
  return new;
end $$;

drop trigger if exists oe_rodada_valida_etapa_trg on public.oe_rodada;
create trigger oe_rodada_valida_etapa_trg
  before insert or update of rodada_id on public.oe_rodada
  for each row execute function public.oe_rodada_valida_etapa();

-- ============================================================================
-- 6. Privilégios, RLS e políticas
--    [REV3-18] A revisão 2 liberava INSERT e UPDATE para QUALQUER usuário autenticado
--    (with check (true)): qualquer pesquisador com conta gravaria e confirmaria
--    elegibilidade. E a leitura using (true) expunha classificações de editais ainda não
--    publicados. As políticas abaixo seguem o padrão já usado nas tabelas oe_* em produção:
--    escrita só para quem passa em oe_is_curador(); leitura pública só do que está
--    confirmado em edital publicado.
--    [REV3-19] Neste banco os privilégios padrão dão TUDO a anon e authenticated em tabela
--    nova (inclusive TRUNCATE, que RLS não cobre). Por isso: revoga tudo e concede o mínimo.
-- ============================================================================
revoke all on public.oe_elegibilidade, public.oe_elegibilidade_evidencia,
              public.oe_elegibilidade_historico, public.oe_proposta_decisao
       from public, anon, authenticated, service_role;

-- [RF-01] gravação direta só alcança classificação PROPOSTA (rascunho); confirmar é do fluxo de
-- decisão, e o registro de decisões não recebe escrita de ninguém pela API.
grant select, insert, update on public.oe_elegibilidade           to authenticated;
grant select, insert         on public.oe_elegibilidade_evidencia to authenticated;
grant select                 on public.oe_elegibilidade_historico to authenticated;
grant select                 on public.oe_proposta_decisao        to authenticated;

-- service_role (credencial atual do Hermes) ignora RLS, mas não ignora privilégios nem triggers:
-- sem DELETE e sem TRUNCATE, "evidência não se apaga" vale também para o agente.
grant select, insert, update on public.oe_elegibilidade           to service_role;
grant select, insert         on public.oe_elegibilidade_evidencia to service_role;
grant select                 on public.oe_elegibilidade_historico to service_role;
grant select                 on public.oe_proposta_decisao        to service_role;    -- só leitura

-- [FA-01][RF-01] só usuário autenticado chama as decisões (e, dentro delas, só curador passa).
-- Visitante e a chave do coletor não têm sequer permissão de execução.
revoke all on function public.oe_eleg_decidir(uuid, text, jsonb, jsonb, text, int) from public, anon, service_role;
grant execute on function public.oe_eleg_decidir(uuid, text, jsonb, jsonb, text, int) to authenticated;
revoke all on function public.oe_contrapartida_decidir(uuid, text, jsonb, text, boolean) from public, anon, service_role;
grant execute on function public.oe_contrapartida_decidir(uuid, text, jsonb, text, boolean) to authenticated;

alter table public.oe_elegibilidade           enable row level security;
alter table public.oe_elegibilidade_evidencia enable row level security;
alter table public.oe_elegibilidade_historico enable row level security;
alter table public.oe_proposta_decisao        enable row level security;

drop policy if exists oe_eleg_leitura on public.oe_elegibilidade;
create policy oe_eleg_leitura on public.oe_elegibilidade
  for select to authenticated
  using (public.oe_is_curador()
         or (status = 'confirmado'
             and exists (select 1 from public.oe_edital e
                          where e.id = oe_elegibilidade.edital_id and e.status_curadoria = 'publicado')));

drop policy if exists oe_eleg_curadoria on public.oe_elegibilidade;
create policy oe_eleg_curadoria on public.oe_elegibilidade
  for insert to authenticated with check (public.oe_is_curador());

drop policy if exists oe_eleg_curadoria_upd on public.oe_elegibilidade;
create policy oe_eleg_curadoria_upd on public.oe_elegibilidade
  for update to authenticated using (public.oe_is_curador()) with check (public.oe_is_curador());

-- a evidência é visível quando a classificação dela é visível (a RLS da mãe vale na subconsulta)
drop policy if exists oe_eleg_evid_leitura on public.oe_elegibilidade_evidencia;
create policy oe_eleg_evid_leitura on public.oe_elegibilidade_evidencia
  for select to authenticated
  using (exists (select 1 from public.oe_elegibilidade g
                  where g.id = oe_elegibilidade_evidencia.elegibilidade_id));

drop policy if exists oe_eleg_evid_curadoria on public.oe_elegibilidade_evidencia;
create policy oe_eleg_evid_curadoria on public.oe_elegibilidade_evidencia
  for insert to authenticated with check (public.oe_is_curador());

drop policy if exists oe_eleg_hist_leitura on public.oe_elegibilidade_historico;
create policy oe_eleg_hist_leitura on public.oe_elegibilidade_historico
  for select to authenticated using (public.oe_is_curador());

-- [FA-01][RF-01] registro de decisão: só a curadoria lê; ninguém insere, altera nem apaga pela API
drop policy if exists oe_proposta_decisao_leitura on public.oe_proposta_decisao;
create policy oe_proposta_decisao_leitura on public.oe_proposta_decisao
  for select to authenticated using (public.oe_is_curador());

-- sem política de UPDATE em evidência, de DELETE em nenhuma, e de escrita no histórico e nas decisões.

-- [RF-06] Última trava: se alguma linha existente mudou, a migração inteira é desfeita.
do $$
declare v_dif text;
begin
  select string_agg(coalesce(d.tabela, a.tabela), ', ') into v_dif
    from oe_backup_pre_fase_a.impressao() d full join _fa_antes a using (tabela)
   where d.linhas is distinct from a.linhas or d.impressao is distinct from a.impressao;
  if v_dif is not null then
    raise exception 'A migracao alterou dados existentes (%): desfeita por inteiro, nada foi gravado.', v_dif;
  end if;
  raise notice 'conferencia: dados existentes identicos antes e depois da migracao';
end $$;

commit;

-- ============================================================================
-- 7. CONFERÊNCIA FINAL (rodar depois do commit)
-- ============================================================================
select 'tabela' as o_que, table_name as nome, '' as detalhe
  from information_schema.tables
 where table_schema='public' and (table_name like 'oe_elegibilidade%' or table_name = 'oe_proposta_decisao')
union all
select 'coluna', column_name, data_type
  from information_schema.columns
 where table_schema='public' and table_name='oe_rodada'
   and column_name in ('etapa','data_oficial','hora_declarada','fuso_original',
                       'prazo_estado','rodada_id','valor_reais')
union all
select 'rls', tablename, rowsecurity::text
  from pg_tables where schemaname='public' and (tablename like 'oe_elegibilidade%' or tablename = 'oe_proposta_decisao')
union all
select 'politica', policyname, tablename || ' · ' || cmd
  from pg_policies where schemaname='public' and (tablename like 'oe_elegibilidade%' or tablename = 'oe_proposta_decisao')
union all
select 'privilegio', c.relname || ' · ' || r.rolname,
       concat_ws(',', case when has_table_privilege(r.rolname,c.oid,'select') then 'S' end,
                      case when has_table_privilege(r.rolname,c.oid,'insert') then 'I' end,
                      case when has_table_privilege(r.rolname,c.oid,'update') then 'U' end,
                      case when has_table_privilege(r.rolname,c.oid,'delete') then 'D' end,
                      case when has_table_privilege(r.rolname,c.oid,'truncate') then 'T' end)
  from pg_class c cross join pg_roles r
 where c.relnamespace='public'::regnamespace and (c.relname like 'oe_elegibilidade%' or c.relname = 'oe_proposta_decisao') and c.relkind='r'
   and r.rolname in ('anon','authenticated','service_role')
union all
select 'funcao', p.proname, case when has_function_privilege('anon', p.oid, 'execute') then 'anon EXECUTA (revisar)' else 'anon nao executa' end
  from pg_proc p where p.pronamespace='public'::regnamespace and p.proname in ('oe_eleg_decidir','oe_contrapartida_decidir')
union all
select 'funcao', p.proname, case when p.prosecdef then 'roda como dono: ' || pg_get_userbyid(p.proowner) else 'roda como quem chama (revisar)' end
  from pg_proc p where p.pronamespace='public'::regnamespace and p.proname in ('oe_eleg_decidir','oe_contrapartida_decidir')
union all
select 'trigger', c.relname || ' · ' || t.tgname, case when t.tgenabled = 'O' then 'ativo' else 'INATIVO (revisar)' end
  from pg_trigger t join pg_class c on c.oid = t.tgrelid
 where not t.tgisinternal and c.relnamespace='public'::regnamespace
   and c.relname in ('oe_extracao','oe_elegibilidade','oe_elegibilidade_evidencia','oe_proposta_decisao')
union all
select 'nao ativado', 'fase B (bloqueio de publicacao)', (to_regprocedure('public.oe_edital_bloqueia_publicacao()') is null)::text
union all
select 'nao ativado', 'fase C (papel operon_coletor)', (not exists (select 1 from pg_roles where rolname='operon_coletor'))::text
union all
select 'vocabulario', 'restricao_ies', pg_get_constraintdef(oid)
  from pg_constraint
 where conrelid='public.oe_edital'::regclass and conname='oe_edital_restricao_ies_check'
order by 1,2;
