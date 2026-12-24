-- ============================================================================
-- Operon Fomento · Contrato v2.2 · FASE B · BLOQUEIO DE PUBLICAÇÃO NO BANCO
--
-- NÃO EXECUTAR sem aprovação de Alessandro, e SOMENTE DEPOIS de:
--   1) a FASE A estar aplicada; e
--   2) a nova tela de curadoria (hoje só em prévia) estar publicada.
-- Motivo: em 24/12/2026 existem 33 propostas restricao_ies_sugerida pendentes. Com este
-- bloqueio ativo e sem a tela para aceitar, editar ou rejeitar cada uma, a curadoria não
-- conseguiria publicar esses editais.
--
-- O que faz: a regra de publicação deixa de depender do botão. Vale para qualquer caminho
-- de escrita (portal, API, SQL, agente). Só age na PASSAGEM para "publicado": ficha já
-- publicada nunca é despublicada e continua editável.
-- ============================================================================

begin;
set local lock_timeout = '5s';

do $$
begin
  if to_regclass('public.oe_elegibilidade') is null then
    raise exception 'FASE A nao aplicada (oe_elegibilidade nao existe). Abortado.';
  end if;
end $$;

-- Lista as pendências que impedem publicar. Também serve à tela (RPC) e sinaliza pendências
-- em fichas já publicadas, sem despublicar. SECURITY INVOKER: cada um vê o que a RLS permite.
create or replace function public.oe_pendencias_publicacao(_edital_id uuid, _restricao_ies text default null)
returns text[]
language plpgsql stable set search_path = public as $$
declare
  v_restr text := _restricao_ies;
  v       text[] := '{}';
  n       int;
begin
  if v_restr is null then
    select restricao_ies into v_restr from public.oe_edital where id = _edital_id;
  end if;

  if v_restr = 'pendente_conflito' then
    v := array_append(v, 'restricao_ies esta como pendente_conflito: os documentos oficiais divergem'::text);
  end if;

  select count(*) into n from public.oe_elegibilidade
   where edital_id = _edital_id and estado = 'conflito_documental';
  if n > 0 then
    v := array_append(v, format('%s classificacao(oes) de elegibilidade em conflito documental aberto', n));
  end if;

  select count(*) into n from public.oe_elegibilidade
   where edital_id = _edital_id and status = 'proposto';
  if n > 0 then
    v := array_append(v, format('%s classificacao(oes) de elegibilidade ainda nao revisada(s) pela curadoria', n));
  end if;

  -- [V2.2-02] ICT com natureza desconhecida é pendência nomeada, não só "não revisada"
  select count(*) into n from public.oe_elegibilidade
   where edital_id = _edital_id and tipo_participante = 'ict'
     and natureza not in ('publica','privada_sem_fins_lucrativos');
  if n > 0 then
    v := array_append(v, format('%s classificacao(oes) de ICT com natureza desconhecida: defina publica ou privada sem fins lucrativos (Lei 10.973/2004, art. 2, V)', n));
  end if;

  select count(*) into n from public.oe_extracao
   where edital_id = _edital_id and campo = 'restricao_ies_sugerida' and status = 'pendente';
  if n > 0 then
    v := array_append(v, format('%s proposta(s) de restricao para IES aguardando revisao', n));
  end if;

  -- contrato 10.1: restricao_ies vazio é bloqueado quando o documento trata do tema
  if v_restr is null and (
       exists (select 1 from public.oe_elegibilidade where edital_id = _edital_id)
    or exists (select 1 from public.oe_extracao
                where edital_id = _edital_id and campo = 'restricao_ies_sugerida')) then
    v := array_append(v, 'restricao_ies esta vazio e o documento trata de elegibilidade institucional'::text);
  end if;

  return v;
end $$;
revoke all on function public.oe_pendencias_publicacao(uuid, text) from public, anon;
grant execute on function public.oe_pendencias_publicacao(uuid, text) to authenticated, service_role;

create or replace function public.oe_edital_bloqueia_publicacao() returns trigger
language plpgsql set search_path = public as $$
declare v text[];
begin
  if new.status_curadoria = 'publicado'
     and (tg_op = 'INSERT' or old.status_curadoria is distinct from 'publicado') then
    v := public.oe_pendencias_publicacao(new.id, new.restricao_ies);
    if cardinality(v) > 0 then
      raise exception 'Publicacao bloqueada: %', array_to_string(v, '; ')
        using errcode = '23514', hint = 'Resolva as pendencias na curadoria e publique de novo.';
    end if;
  end if;
  return new;
end $$;

drop trigger if exists oe_edital_bloqueia_publicacao_trg on public.oe_edital;
create trigger oe_edital_bloqueia_publicacao_trg
  before insert or update of status_curadoria on public.oe_edital
  for each row execute function public.oe_edital_bloqueia_publicacao();

commit;

-- CONFERÊNCIA: fichas JÁ publicadas com pendência (apenas sinaliza; nada é despublicado)
select e.id, e.numero, e.ano, public.oe_pendencias_publicacao(e.id) as pendencias
  from public.oe_edital e
 where e.status_curadoria = 'publicado'
   and cardinality(public.oe_pendencias_publicacao(e.id)) > 0;
