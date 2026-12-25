-- ============================================================================
-- Operon · fase A · CÓPIA DE SEGURANÇA PRÉVIA (OBRIGATÓRIA: a fase A não roda sem ela)
--
-- Rodar no SQL Editor imediatamente ANTES da fase A, apenas com aprovação de Alessandro e
-- com a coleta (Hermes) e a curadoria paradas.
-- Não altera nenhuma tabela existente. Em uma única transação, com as escritas travadas:
--   1. copia seis tabelas do Operon para um schema à parte, que a API não expõe e sobre o
--      qual ninguém tem privilégio (um conjunto novo por execução, com data e hora no nome);
--   2. relê cada cópia e compara com a tabela original (contagem e impressão digital);
--      se alguma diferir, PARA e não deixa nada gravado;
--   3. anota o resultado em oe_backup_pre_fase_a.manifesto.
-- A fase A só executa se o conjunto mais recente estiver conferido e idêntico aos dados do
-- momento: qualquer escrita entre esta cópia e a migração faz a migração desistir.
-- Esta cópia é a rede adicional; o backup da própria plataforma (Database > Backups) deve
-- ser confirmado antes, no painel. Restauração: restaurar_backup_pre_fase_a.sql.
-- Para apagar depois (decisão humana):  drop schema oe_backup_pre_fase_a cascade;
-- ============================================================================
begin;
set local lock_timeout = '5s';
lock table public.oe_extracao, public.oe_edital, public.oe_rodada, public.oe_documento,
           public.oe_evento, public.oe_seguidor_edital in share row exclusive mode;

create schema if not exists oe_backup_pre_fase_a;
revoke all on schema oe_backup_pre_fase_a from public, anon, authenticated, service_role;

create table if not exists oe_backup_pre_fase_a.manifesto (
  conjunto  text not null,
  tabela    text not null,
  copia     text not null,
  linhas    bigint not null,
  impressao text not null,
  conferido boolean not null default false,
  criado_em timestamptz not null default now(),
  primary key (conjunto, tabela)
);

-- Impressão digital das tabelas vivas. A mesma fórmula de conferencia_preservacao.sql.
-- As colunas que a fase A acrescenta a oe_rodada ficam fora, para valer antes e depois dela.
create or replace function oe_backup_pre_fase_a.impressao()
returns table (tabela text, linhas bigint, impressao text)
language sql stable set search_path = public as $$
  select 'oe_extracao'::text, count(*),
         coalesce(md5(string_agg(md5(concat_ws('|', id, edital_id, fonte_id, url_origem, campo, valor, trecho_origem, documento_id,
             pagina, confianca, status, revisado_por, extract(epoch from revisado_em), extract(epoch from created_at))), '' order by id)), '')
    from public.oe_extracao
  union all select 'oe_edital', count(*), coalesce(md5(string_agg(md5(to_jsonb(x)::text), '' order by id)), '') from public.oe_edital x
  union all select 'oe_rodada', count(*), coalesce(md5(string_agg(md5((to_jsonb(x) - array['etapa','data_oficial','hora_declarada','fuso_original','prazo_estado','rodada_id','valor_reais'])::text), '' order by id)), '') from public.oe_rodada x
  union all select 'oe_documento', count(*), coalesce(md5(string_agg(md5(to_jsonb(x)::text), '' order by id)), '') from public.oe_documento x
  union all select 'oe_evento', count(*), coalesce(md5(string_agg(md5(to_jsonb(x)::text), '' order by id)), '') from public.oe_evento x
  union all select 'oe_seguidor_edital', count(*), coalesce(md5(string_agg(md5(to_jsonb(x)::text), '' order by user_id, edital_id)), '') from public.oe_seguidor_edital x
$$;
revoke all on function oe_backup_pre_fase_a.impressao() from public, anon, authenticated, service_role;

do $$
declare
  v text := to_char(clock_timestamp(), 'YYYYMMDD_HH24MISS_US') || '_' || substring(replace(gen_random_uuid()::text,'-','') from 1 for 8);
  r record; n bigint; h text; f text;
begin
  for r in select * from oe_backup_pre_fase_a.impressao() loop
    execute format('create table oe_backup_pre_fase_a.%I as select * from public.%I', r.tabela || '_' || v, r.tabela);
    -- relê a CÓPIA com a mesma fórmula da tabela viva
    f := case r.tabela
      when 'oe_extracao' then
        $f$select count(*), coalesce(md5(string_agg(md5(concat_ws('|', id, edital_id, fonte_id, url_origem, campo, valor, trecho_origem, documento_id,
             pagina, confianca, status, revisado_por, extract(epoch from revisado_em), extract(epoch from created_at))), '' order by id)), '') from oe_backup_pre_fase_a.%I$f$
      when 'oe_rodada' then
        $f$select count(*), coalesce(md5(string_agg(md5((to_jsonb(x) - array['etapa','data_oficial','hora_declarada','fuso_original','prazo_estado','rodada_id','valor_reais'])::text), '' order by id)), '') from oe_backup_pre_fase_a.%I x$f$
      when 'oe_seguidor_edital' then
        $f$select count(*), coalesce(md5(string_agg(md5(to_jsonb(x)::text), '' order by user_id, edital_id)), '') from oe_backup_pre_fase_a.%I x$f$
      else
        $f$select count(*), coalesce(md5(string_agg(md5(to_jsonb(x)::text), '' order by id)), '') from oe_backup_pre_fase_a.%I x$f$
    end;
    execute format(f, r.tabela || '_' || v) into n, h;
    if n is distinct from r.linhas or h is distinct from r.impressao then
      raise exception 'A copia de % difere da tabela original (% x % linhas). Copia de seguranca abortada, nada foi gravado.', r.tabela, n, r.linhas;
    end if;
    insert into oe_backup_pre_fase_a.manifesto (conjunto, tabela, copia, linhas, impressao, conferido)
    values (v, r.tabela, r.tabela || '_' || v, n, h, true);
    raise notice 'copia conferida: oe_backup_pre_fase_a.% (% linha(s))', r.tabela || '_' || v, n;
  end loop;
end $$;
revoke all on all tables in schema oe_backup_pre_fase_a from public, anon, authenticated, service_role;
commit;

select conjunto, tabela, linhas, impressao, conferido, criado_em
  from oe_backup_pre_fase_a.manifesto
 where conjunto = (select max(conjunto) from oe_backup_pre_fase_a.manifesto)
 order by tabela;
