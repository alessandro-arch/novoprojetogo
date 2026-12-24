-- ============================================================================
-- Operon Fomento · Contrato v2.2 · FASE C · PAPEL DE MENOR PRIVILÉGIO DO COLETOR
--
-- NÃO EXECUTAR sem aprovação de Alessandro. Depende da FASE A.
-- Separada da FASE A porque é a pendência nº 2 do changelog (decisão humana): criar o papel
-- não muda nada enquanto o Hermes usar a chave service_role. A troca só acontece quando for
-- emitido um JWT com "role":"operon_coletor", o que exige o segredo JWT do projeto.
--
-- O que a revisão 2 deixava em aberto e esta fase corrige:
--   [REV3-20] grant select on ALL tables in schema public: dava ao coletor leitura de
--             perfis, alunos, auditoria e extratos bancários. Agora só as tabelas oe_* que usa.
--   [REV3-21] Em produção todas as tabelas oe_* têm RLS com políticas baseadas em
--             oe_is_curador(). Um papel sem política não lê nem grava NADA: o teste T5 da
--             revisão 2 passou porque o banco de teste não tinha as políticas de produção.
--             Aqui o papel recebe políticas próprias.
--   [REV3-22] Faltava "grant operon_coletor to authenticator": sem isso o PostgREST recusa o JWT.
--   [REV3-23] Privilégio por coluna não impede: criar ficha já publicada, aprovar a própria
--             proposta em oe_extracao, nem trocar um valor já confirmado. Políticas e trigger
--             abaixo fecham os três caminhos.
--   [REV3-24] O coletor atualiza o estado da fonte (ultima_coleta_em, falhas_seguidas...):
--             faltava o privilégio em oe_fonte.
-- PONTO A CONFIRMAR COM O HERMES antes de executar: a lista de tabelas e colunas que o
-- coletor realmente grava (oe_envio e oe_destinatario ficaram de fora de propósito).
-- ============================================================================

begin;
set local lock_timeout = '5s';

do $$
begin
  if to_regclass('public.oe_elegibilidade') is null then
    raise exception 'FASE A nao aplicada (oe_elegibilidade nao existe). Abortado.';
  end if;
  if not exists (select 1 from pg_roles where rolname='operon_coletor') then
    create role operon_coletor nologin noinherit;
    raise notice 'papel operon_coletor criado (sem login: o acesso e via JWT do PostgREST)';
  else
    raise notice 'papel operon_coletor ja existe';
  end if;
end $$;

comment on role operon_coletor is
  'Coletor do Operon: escreve campos factuais e propostas; nao confirma curadoria e nao apaga nada.';

grant operon_coletor to authenticator;
grant usage on schema public to operon_coletor;
-- as validações da FASE A consultam auth.uid(); o papel precisa alcançar o schema auth
grant usage on schema auth to operon_coletor;

-- parte do zero: nada herdado de execuções anteriores
revoke all on all tables in schema public from operon_coletor;

-- leitura: só o que a coleta consulta
grant select on public.oe_fonte, public.oe_edital, public.oe_rodada, public.oe_documento,
                public.oe_evento, public.oe_extracao, public.oe_coleta, public.oe_snapshot,
                public.oe_elegibilidade, public.oe_elegibilidade_evidencia to operon_coletor;

-- oe_edital: cria rascunho e atualiza só o factual
grant insert on public.oe_edital to operon_coletor;
grant update (titulo, categoria, orgao, situacao, url_oficial, publicado_em, visto_ultima_vez_em,
              abrangencia, valor_total_reais, valor_tipo, valor_observacao)
      on public.oe_edital to operon_coletor;

grant insert, update on public.oe_rodada, public.oe_documento, public.oe_evento,
                        public.oe_coleta, public.oe_snapshot to operon_coletor;

-- oe_extracao: propõe; não revisa
grant insert on public.oe_extracao to operon_coletor;
grant update (valor, trecho_origem, documento_id, pagina, confianca, url_origem)
      on public.oe_extracao to operon_coletor;

-- oe_fonte: só o estado da coleta
grant update (ultima_coleta_em, ultimo_ok_em, falhas_seguidas, ultimo_erro)
      on public.oe_fonte to operon_coletor;

-- elegibilidade: propõe classificação e junta evidência
grant insert on public.oe_elegibilidade to operon_coletor;
grant update (forma, estado, condicao, territorio) on public.oe_elegibilidade to operon_coletor;
grant insert on public.oe_elegibilidade_evidencia to operon_coletor;

-- ---------------------------------------------------------------------------
-- Políticas do papel (RLS). Sem elas o papel não enxerga nem grava nenhuma linha.
-- ---------------------------------------------------------------------------
do $$
declare t text;
begin
  -- leitura e escrita simples nas tabelas puramente factuais
  foreach t in array array['oe_rodada','oe_documento','oe_evento','oe_coleta','oe_snapshot'] loop
    execute format('drop policy if exists %I on public.%I', t || '_coletor', t);
    execute format('create policy %I on public.%I for all to operon_coletor using (true) with check (true)',
                   t || '_coletor', t);
  end loop;
end $$;

drop policy if exists oe_edital_coletor_le on public.oe_edital;
create policy oe_edital_coletor_le on public.oe_edital
  for select to operon_coletor using (true);

-- criação: sempre rascunho e sem nenhum campo de curadoria
drop policy if exists oe_edital_coletor_cria on public.oe_edital;
create policy oe_edital_coletor_cria on public.oe_edital
  for insert to operon_coletor
  with check (status_curadoria = 'rascunho'
              and verificado_em is null and verificado_por is null
              and valor_confirmado_em is null and valor_confirmado_por is null
              and arquivado_em is null and arquivado_motivo is null
              and objetivo is null and quem_pode is null and recursos is null
              and contrapartida is null and resumo_tldr is null
              and requisitos_ies is null and restricao_ies is null
              and cardinality(areas) = 0);

drop policy if exists oe_edital_coletor_atualiza on public.oe_edital;
create policy oe_edital_coletor_atualiza on public.oe_edital
  for update to operon_coletor using (true) with check (true);

drop policy if exists oe_fonte_coletor_atualiza on public.oe_fonte;
create policy oe_fonte_coletor_atualiza on public.oe_fonte
  for update to operon_coletor using (true) with check (true);

-- propostas: nascem e permanecem pendentes; revisar é da curadoria
drop policy if exists oe_extracao_coletor_le on public.oe_extracao;
create policy oe_extracao_coletor_le on public.oe_extracao
  for select to operon_coletor using (true);
drop policy if exists oe_extracao_coletor_cria on public.oe_extracao;
create policy oe_extracao_coletor_cria on public.oe_extracao
  for insert to operon_coletor
  with check (status = 'pendente' and revisado_por is null and revisado_em is null);
drop policy if exists oe_extracao_coletor_atualiza on public.oe_extracao;
create policy oe_extracao_coletor_atualiza on public.oe_extracao
  for update to operon_coletor
  using (status = 'pendente') with check (status = 'pendente');

-- [V2.2-04] o coletor também não grava ICT x privada_com_fins_lucrativos (trigger e check da
-- fase A valem para todos os papéis). Nomenclatura ambígua ou estrangeira: propor ICT com
-- natureza = nao_informado e juntar o trecho original, que fica para a revisão humana.
drop policy if exists oe_eleg_coletor_le on public.oe_elegibilidade;
create policy oe_eleg_coletor_le on public.oe_elegibilidade
  for select to operon_coletor using (true);
drop policy if exists oe_eleg_coletor_cria on public.oe_elegibilidade;
create policy oe_eleg_coletor_cria on public.oe_elegibilidade
  for insert to operon_coletor with check (status = 'proposto');
drop policy if exists oe_eleg_coletor_atualiza on public.oe_elegibilidade;
create policy oe_eleg_coletor_atualiza on public.oe_elegibilidade
  for update to operon_coletor using (status = 'proposto') with check (status = 'proposto');

drop policy if exists oe_eleg_evid_coletor_le on public.oe_elegibilidade_evidencia;
create policy oe_eleg_evid_coletor_le on public.oe_elegibilidade_evidencia
  for select to operon_coletor using (true);
drop policy if exists oe_eleg_evid_coletor_cria on public.oe_elegibilidade_evidencia;
create policy oe_eleg_evid_coletor_cria on public.oe_elegibilidade_evidencia
  for insert to operon_coletor with check (true);

-- ---------------------------------------------------------------------------
-- Valor confirmado pela curadoria não é trocado pelo coletor.
-- Só age quando quem grava é o papel operon_coletor: curadoria e manutenção não são afetadas.
-- ---------------------------------------------------------------------------
create or replace function public.oe_edital_protege_valor_confirmado() returns trigger
language plpgsql set search_path = public as $$
begin
  if current_user = 'operon_coletor' and old.valor_confirmado_em is not null
     and (new.valor_total_reais, new.valor_tipo, new.valor_observacao)
         is distinct from (old.valor_total_reais, old.valor_tipo, old.valor_observacao) then
    raise exception 'Valor ja confirmado pela curadoria: a coleta deve propor a mudanca em oe_extracao.'
      using errcode = '42501';
  end if;
  return new;
end $$;

drop trigger if exists oe_edital_protege_valor_confirmado_trg on public.oe_edital;
create trigger oe_edital_protege_valor_confirmado_trg
  before update of valor_total_reais, valor_tipo, valor_observacao on public.oe_edital
  for each row execute function public.oe_edital_protege_valor_confirmado();

commit;

-- CONFERÊNCIA
select c.relname as tabela,
       concat_ws(',', case when has_table_privilege('operon_coletor',c.oid,'select') then 'S' end,
                      case when has_table_privilege('operon_coletor',c.oid,'insert') then 'I' end,
                      case when has_table_privilege('operon_coletor',c.oid,'update') then 'U(tabela)' end,
                      case when has_table_privilege('operon_coletor',c.oid,'delete') then 'D' end) as privilegios,
       (select count(*) from pg_policies p where p.schemaname='public' and p.tablename=c.relname
                                             and 'operon_coletor' = any(p.roles)) as politicas
  from pg_class c
 where c.relnamespace='public'::regnamespace and c.relkind='r'
   and has_table_privilege('operon_coletor', c.oid, 'select')
 order by 1;
