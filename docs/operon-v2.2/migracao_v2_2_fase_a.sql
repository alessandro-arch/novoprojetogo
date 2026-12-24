-- ============================================================================
-- Operon Fomento · migração para o Contrato de Dados v2.2   (24/12/2026)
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
              public.oe_elegibilidade_historico from public, anon, authenticated, service_role;

grant select, insert, update on public.oe_elegibilidade           to authenticated;
grant select, insert         on public.oe_elegibilidade_evidencia to authenticated;
grant select                 on public.oe_elegibilidade_historico to authenticated;

-- service_role (credencial atual do Hermes) ignora RLS, mas não ignora privilégios:
-- sem DELETE e sem TRUNCATE, "evidência não se apaga" vale também para o agente.
grant select, insert, update on public.oe_elegibilidade           to service_role;
grant select, insert         on public.oe_elegibilidade_evidencia to service_role;
grant select                 on public.oe_elegibilidade_historico to service_role;

alter table public.oe_elegibilidade           enable row level security;
alter table public.oe_elegibilidade_evidencia enable row level security;
alter table public.oe_elegibilidade_historico enable row level security;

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

-- sem política de UPDATE em evidência, de DELETE em nenhuma e de escrita no histórico.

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
select 'vocabulario', 'restricao_ies', pg_get_constraintdef(oid)
  from pg_constraint
 where conrelid='public.oe_edital'::regclass and conname='oe_edital_restricao_ies_check'
order by 1,2;
