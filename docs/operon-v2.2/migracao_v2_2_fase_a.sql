-- ============================================================================
-- Operon Fomento · migração para o Contrato de Dados v2.2   (24/12/2026)
-- VERSÃO DEFINITIVA DA FASE A, para aprovação final. Em relação à versão anterior:
--   [FA-01] decisão humana atômica: função oe_eleg_decidir + tabela oe_elegibilidade_decisao
--   [FA-02] "análise pendente" não pode ser confirmada (antes só a tela impedia)
--   [FA-03] verificação prévia das colunas de oe_extracao usadas pela decisão
-- A fase A NÃO cria trigger em oe_extracao, oe_edital, oe_documento ou oe_evento, NÃO ativa o
-- bloqueio de publicação (fase B) e NÃO cria o papel do coletor (fase C).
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
  status             text not null default 'proposto' check (status in ('proposto','confirmado')),
  confirmado_por     uuid,
  confirmado_em      timestamptz,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),

  constraint oe_elegibilidade_chave unique (edital_id, tipo_participante, papel, natureza),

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

comment on table public.oe_elegibilidade is
  'Elegibilidade por participante, papel e natureza (Contrato de Dados v2.2). '
  'status=confirmado so pela curadoria humana autenticada: confirmado_por e confirmado_em sao '
  'carimbados pelo banco (trigger oe_eleg_protege_curadoria), nunca informados por quem escreve.';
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
  'Exigencia territorial do PARTICIPANTE (curadoria), distinta de oe_edital.abrangencia. '
  'Convencao proposta para permitir filtro: vazio ou "sem_exigencia" = qualquer UF; "BR" = sede no '
  'Brasil; siglas de UF separadas por virgula (ex.: "ES" ou "ES,MG"). Detalhes ficam em condicao.';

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
  v_manut boolean := current_user in ('postgres','supabase_admin');
begin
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
    if old.status = 'confirmado' and not (v_cur or v_manut) then
      raise exception 'Classificacao confirmada pela curadoria nao pode ser alterada pela coleta.'
        using errcode = '42501';
    end if;
  end if;

  if new.status = 'confirmado' then
    if tg_op = 'INSERT'
       or old.status <> 'confirmado'
       or (new.forma, new.estado, new.condicao, new.territorio)
          is distinct from (old.forma, old.estado, old.condicao, old.territorio) then
      if v_uid is null or not v_cur then
        raise exception 'Somente a curadoria humana autenticada confirma uma classificacao.'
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

-- 4.3 Evidência mínima e conflito com duas evidências divergentes (DEFERRED: rodam no COMMIT)
--   [REV3-12] search_path fixo; valida a classificação antiga e a nova quando a evidência
--   muda de dono; as duas evidências divergentes precisam vir de origens distintas.
create or replace function public.oe_eleg_confere(_id uuid) returns void
language plpgsql set search_path = public as $$
declare v_estado text; v_tipo text; v_nat text; v_status text; v_tot int; v_div int;
begin
  select estado, tipo_participante, natureza, status into v_estado, v_tipo, v_nat, v_status
    from public.oe_elegibilidade where id = _id;
  if v_estado is null then return; end if;

  select count(*),
         count(distinct coalesce(documento_id::text, url, '') || '|' || coalesce(item,'') || '|' || coalesce(pagina,''))
           filter (where divergente)
    into v_tot, v_div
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

-- 4.5 [FA-01] DECISÃO HUMANA ATÔMICA sobre uma proposta do coletor (versão definitiva da fase A)
--   O portal fala com o banco por chamadas independentes: gravar a classificação, depois as
--   evidências e depois marcar a proposta como revisada seriam três gravações separadas, e uma
--   falha no meio deixaria a matriz pela metade. A função abaixo faz tudo em UMA transação:
--     proposta de oe_extracao (pendente)  ->  classificação confirmada + N evidências
--                                         ->  proposta marcada aprovado / editado / descartado
--                                         ->  registro da decisão (quem, quando, motivo, retrato)
--   Ou grava tudo, ou não grava nada. A proposta original (valor) nunca é reescrita.
--   SECURITY INVOKER de propósito: RLS, privilégios e os triggers acima continuam valendo.
--   Nenhum nome do contrato muda; tabela e função são objetos novos e aditivos.
create table if not exists public.oe_elegibilidade_decisao (
  id               uuid primary key default gen_random_uuid(),
  -- sem FK: é um retrato. Não pode impedir a coleta nem sumir por cascata com a proposta.
  extracao_id      uuid not null,
  edital_id        uuid not null references public.oe_edital(id) on delete restrict,
  elegibilidade_id uuid references public.oe_elegibilidade(id) on delete restrict,
  decisao          text not null check (decisao in ('aprovar','corrigir','rejeitar')),
  motivo           text,
  proposta         jsonb not null,   -- a linha de oe_extracao como estava ao ser decidida
  classificacao    jsonb,            -- o que a curadoria confirmou (nulo na rejeição)
  evidencias       jsonb,            -- as evidências juntadas nesta decisão
  decidido_por     uuid not null,    -- carimbado pelo banco (auth.uid()), nunca informado
  decidido_em      timestamptz not null default now(),
  constraint oe_eleg_decisao_uma_por_proposta unique (extracao_id),
  constraint oe_eleg_decisao_alvo_ok check ((decisao = 'rejeitar') = (elegibilidade_id is null)),
  constraint oe_eleg_decisao_motivo_ok check (
    decisao = 'aprovar' or char_length(btrim(coalesce(motivo,''))) >= 10)
);
create index if not exists oe_eleg_decisao_edital_idx on public.oe_elegibilidade_decisao (edital_id);
create index if not exists oe_eleg_decisao_eleg_idx   on public.oe_elegibilidade_decisao (elegibilidade_id);
comment on table public.oe_elegibilidade_decisao is
  'Decisao humana sobre cada proposta de elegibilidade do coletor (aprovar, corrigir, rejeitar). '
  'So insercao, feita por oe_eleg_decidir na mesma transacao da classificacao e das evidencias. '
  'decidido_por e decidido_em sao carimbados pelo banco. Guarda o retrato da proposta original.';

create or replace function public.oe_eleg_decisao_carimba() returns trigger
language plpgsql set search_path = public as $$
declare v_uid uuid := auth.uid(); v_st text; v_rev uuid; v_campo text;
begin
  if v_uid is null or not coalesce(public.oe_is_curador(), false) then
    raise exception 'Somente a curadoria humana autenticada registra uma decisao.' using errcode = '42501';
  end if;
  -- o registro só existe junto com a decisão de verdade: a proposta já tem de estar revisada,
  -- por este mesmo usuário, com o status correspondente (é o que oe_eleg_decidir acabou de fazer)
  select status, revisado_por, campo into v_st, v_rev, v_campo
    from public.oe_extracao where id = new.extracao_id;
  if v_campo is distinct from 'elegibilidade_participante' or v_rev is distinct from v_uid
     or v_st is distinct from (case new.decisao when 'aprovar' then 'aprovado'
                                                when 'corrigir' then 'editado' else 'descartado' end) then
    raise exception 'O registro de decisao so e gravado junto com a propria decisao (use oe_eleg_decidir).'
      using errcode = '23514';
  end if;
  new.decidido_por := v_uid;
  new.decidido_em  := now();
  return new;
end $$;

drop trigger if exists oe_eleg_decisao_carimba_trg on public.oe_elegibilidade_decisao;
create trigger oe_eleg_decisao_carimba_trg
  before insert on public.oe_elegibilidade_decisao
  for each row execute function public.oe_eleg_decisao_carimba();

-- _classificacao (só em "corrigir"): {tipo_participante, papel, natureza, estado, forma, condicao,
--     territorio, identificacao, papel_conferido}
-- _evidencias: [{documento_id, versao, item, pagina, url, trecho, divergente}, ...]
--     aprovar : a evidência da própria proposta entra sempre; as informadas são acrescentadas
--     corrigir: valem as informadas; se nenhuma for informada, vale a da proposta
create or replace function public.oe_eleg_decidir(
  _extracao_id uuid, _decisao text, _classificacao jsonb default null,
  _evidencias jsonb default null, _motivo text default null)
returns jsonb
language plpgsql security invoker set search_path = public as $$
declare
  v_uid    uuid := auth.uid();
  p        public.oe_extracao%rowtype;
  v_prop   jsonb;
  c        jsonb;
  v_evs    jsonb := '[]'::jsonb;
  ev       jsonb;
  v_id     uuid;
  v_st     text;
  v_doc    uuid;
  v_trecho text;
  v_n      int := 0;
  v_tipo text; v_papel text; v_nat text; v_estado text; v_forma text; v_cond text; v_terr text; v_ident text;
  v_motivo text := nullif(btrim(coalesce(_motivo,'')), '');
  v_novo   text;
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
      using errcode = '55000';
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
    insert into public.oe_elegibilidade_decisao (extracao_id, edital_id, decisao, motivo, proposta)
    values (p.id, p.edital_id, 'rejeitar', v_motivo, to_jsonb(p));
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
    c := _classificacao;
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
  v_terr   := nullif(btrim(coalesce(c->>'territorio','')), '');
  v_ident  := coalesce(nullif(btrim(coalesce(c->>'identificacao','')), ''),
                       nullif(btrim(coalesce(c->>'observacao','')), ''));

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

  -- evidência da própria proposta
  if _decisao = 'aprovar' or jsonb_typeof(_evidencias) is distinct from 'array'
     or jsonb_array_length(_evidencias) = 0 then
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
        'documento_id', v_doc, 'versao', v_prop #>> '{documento,versao}', 'item', v_prop->>'item',
        'pagina', coalesce(p.pagina::text, v_prop->>'pagina'),
        'url', coalesce(v_prop #>> '{documento,url}', p.url_origem),
        'trecho', v_trecho, 'divergente', false));
    end if;
  end if;
  if jsonb_typeof(_evidencias) = 'array' then v_evs := v_evs || _evidencias; end if;

  select id, status into v_id, v_st from public.oe_elegibilidade
   where edital_id = p.edital_id and tipo_participante = v_tipo and papel = v_papel and natureza = v_nat
   for update;
  if found then
    if v_st = 'confirmado' then
      raise exception 'Ja existe classificacao confirmada para este edital, tipo, papel e natureza. Revise-a em vez de confirmar outra.'
        using errcode = '23505';
    end if;
    update public.oe_elegibilidade
       set forma = v_forma, estado = v_estado, condicao = v_cond, territorio = v_terr, status = 'confirmado'
     where id = v_id;
  else
    insert into public.oe_elegibilidade
      (edital_id, tipo_participante, papel, natureza, forma, estado, condicao, territorio, status)
    values (p.edital_id, v_tipo, v_papel, v_nat, v_forma, v_estado, v_cond, v_terr, 'confirmado')
    returning id into v_id;
  end if;

  for ev in select * from jsonb_array_elements(v_evs) loop
    insert into public.oe_elegibilidade_evidencia
      (elegibilidade_id, documento_id, versao, item, pagina, url, trecho, divergente)
    values (v_id, nullif(ev->>'documento_id','')::uuid, nullif(ev->>'versao',''), nullif(ev->>'item',''),
            nullif(ev->>'pagina',''), nullif(ev->>'url',''), ev->>'trecho',
            coalesce((ev->>'divergente')::boolean, false));
    v_n := v_n + 1;
  end loop;

  -- valida agora (e de novo no COMMIT, pelos triggers DEFERRED): sem evidência, nada fica gravado
  perform public.oe_eleg_confere(v_id);

  v_novo := case _decisao when 'aprovar' then 'aprovado' else 'editado' end;
  update public.oe_extracao set status = v_novo, revisado_por = v_uid, revisado_em = now()
   where id = p.id;

  insert into public.oe_elegibilidade_decisao
    (extracao_id, edital_id, elegibilidade_id, decisao, motivo, proposta, classificacao, evidencias)
  values (p.id, p.edital_id, v_id, _decisao, v_motivo, to_jsonb(p),
          jsonb_build_object('tipo_participante', v_tipo, 'papel', v_papel, 'natureza', v_nat,
                             'estado', v_estado, 'forma', v_forma, 'condicao', v_cond,
                             'territorio', v_terr, 'identificacao', v_ident,
                             'papel_conferido', c->>'papel_conferido'),
          v_evs);

  return jsonb_build_object('decisao', _decisao, 'status_proposta', v_novo,
                            'elegibilidade_id', v_id, 'evidencias', v_n);
end $$;

comment on function public.oe_eleg_decidir(uuid, text, jsonb, jsonb, text) is
  'Decisao da curadoria humana sobre UMA proposta de elegibilidade do coletor, em uma unica '
  'transacao: classificacao confirmada + evidencias + revisao da proposta + registro da decisao.';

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
              public.oe_elegibilidade_historico, public.oe_elegibilidade_decisao
       from public, anon, authenticated, service_role;

grant select, insert, update on public.oe_elegibilidade           to authenticated;
grant select, insert         on public.oe_elegibilidade_evidencia to authenticated;
grant select                 on public.oe_elegibilidade_historico to authenticated;
grant select, insert         on public.oe_elegibilidade_decisao   to authenticated;   -- [FA-01]

-- service_role (credencial atual do Hermes) ignora RLS, mas não ignora privilégios:
-- sem DELETE e sem TRUNCATE, "evidência não se apaga" vale também para o agente.
grant select, insert, update on public.oe_elegibilidade           to service_role;
grant select, insert         on public.oe_elegibilidade_evidencia to service_role;
grant select                 on public.oe_elegibilidade_historico to service_role;
grant select                 on public.oe_elegibilidade_decisao   to service_role;    -- só leitura

-- [FA-01] só usuário autenticado chama a decisão (e, dentro dela, só curador passa).
-- Visitante e a chave do coletor não têm sequer permissão de execução.
revoke all on function public.oe_eleg_decidir(uuid, text, jsonb, jsonb, text) from public, anon, service_role;
grant execute on function public.oe_eleg_decidir(uuid, text, jsonb, jsonb, text) to authenticated;

alter table public.oe_elegibilidade           enable row level security;
alter table public.oe_elegibilidade_evidencia enable row level security;
alter table public.oe_elegibilidade_historico enable row level security;
alter table public.oe_elegibilidade_decisao   enable row level security;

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

-- [FA-01] registro de decisão: só a curadoria lê e insere; ninguém altera nem apaga
drop policy if exists oe_eleg_decisao_leitura on public.oe_elegibilidade_decisao;
create policy oe_eleg_decisao_leitura on public.oe_elegibilidade_decisao
  for select to authenticated using (public.oe_is_curador());
drop policy if exists oe_eleg_decisao_curadoria on public.oe_elegibilidade_decisao;
create policy oe_eleg_decisao_curadoria on public.oe_elegibilidade_decisao
  for insert to authenticated with check (public.oe_is_curador());

-- sem política de UPDATE em evidência e em decisão, de DELETE em nenhuma e de escrita no histórico.

commit;

-- ============================================================================
-- 7. CONFERÊNCIA FINAL (rodar depois do commit)
-- ============================================================================
select 'tabela' as o_que, table_name as nome, '' as detalhe
  from information_schema.tables
 where table_schema='public' and table_name like 'oe_elegibilidade%'
union all
select 'coluna', column_name, data_type
  from information_schema.columns
 where table_schema='public' and table_name='oe_rodada'
   and column_name in ('etapa','data_oficial','hora_declarada','fuso_original',
                       'prazo_estado','rodada_id','valor_reais')
union all
select 'rls', tablename, rowsecurity::text
  from pg_tables where schemaname='public' and tablename like 'oe_elegibilidade%'
union all
select 'politica', policyname, tablename || ' · ' || cmd
  from pg_policies where schemaname='public' and tablename like 'oe_elegibilidade%'
union all
select 'privilegio', c.relname || ' · ' || r.rolname,
       concat_ws(',', case when has_table_privilege(r.rolname,c.oid,'select') then 'S' end,
                      case when has_table_privilege(r.rolname,c.oid,'insert') then 'I' end,
                      case when has_table_privilege(r.rolname,c.oid,'update') then 'U' end,
                      case when has_table_privilege(r.rolname,c.oid,'delete') then 'D' end,
                      case when has_table_privilege(r.rolname,c.oid,'truncate') then 'T' end)
  from pg_class c cross join pg_roles r
 where c.relnamespace='public'::regnamespace and c.relname like 'oe_elegibilidade%' and c.relkind='r'
   and r.rolname in ('anon','authenticated','service_role')
union all
select 'funcao', p.proname, case when has_function_privilege('anon', p.oid, 'execute') then 'anon EXECUTA (revisar)' else 'anon nao executa' end
  from pg_proc p where p.pronamespace='public'::regnamespace and p.proname = 'oe_eleg_decidir'
union all
select 'nao ativado', 'fase B (bloqueio de publicacao)', (to_regprocedure('public.oe_edital_bloqueia_publicacao()') is null)::text
union all
select 'nao ativado', 'fase C (papel operon_coletor)', (not exists (select 1 from pg_roles where rolname='operon_coletor'))::text
union all
select 'vocabulario', 'restricao_ies', pg_get_constraintdef(oid)
  from pg_constraint
 where conrelid='public.oe_edital'::regclass and conname='oe_edital_restricao_ies_check'
order by 1,2;
