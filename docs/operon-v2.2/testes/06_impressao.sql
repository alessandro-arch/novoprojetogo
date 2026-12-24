-- Impressão digital dos dados ANTES da migração. Mesma fórmula de conferencia_preservacao.sql,
-- para que os números do banco isolado possam ser comparados com os da produção.
create table t.ids_antes as select id from public.oe_extracao;
create view t.prop as select id, edital_id, status, valor::jsonb as j from public.oe_extracao where campo = 'elegibilidade_participante';
grant select on t.ids_antes, t.prop to public;

create or replace function t.impressao() returns table (tabela text, grupo text, n bigint, impressao text)
language sql stable as $$
  select 'oe_extracao', campo || ' · ' || status, count(*),
         md5(string_agg(md5(concat_ws('|', id, edital_id, fonte_id, url_origem, campo, valor, trecho_origem, documento_id,
             pagina, confianca, status, revisado_por, extract(epoch from revisado_em), extract(epoch from created_at))), '' order by id))
    from public.oe_extracao where id in (select id from t.ids_antes) group by campo, status
  union all select 'oe_edital', '', count(*), md5(string_agg(md5(to_jsonb(x)::text), '' order by id)) from public.oe_edital x
  union all select 'oe_rodada', '', count(*), md5(string_agg(md5((to_jsonb(x) - array['etapa','data_oficial','hora_declarada','fuso_original','prazo_estado','rodada_id','valor_reais'])::text), '' order by id)) from public.oe_rodada x
  union all select 'oe_documento', '', count(*), md5(string_agg(md5(to_jsonb(x)::text), '' order by id)) from public.oe_documento x
  union all select 'oe_evento', '', count(*), coalesce(md5(string_agg(md5(to_jsonb(x)::text), '' order by id)), '') from public.oe_evento x
  union all select 'oe_seguidor_edital', '', count(*), md5(string_agg(md5(to_jsonb(x)::text), '' order by user_id, edital_id)) from public.oe_seguidor_edital x
$$;
create table t.antes as select * from t.impressao();
grant select on t.antes to public;

create or replace function t.igual_antes() returns boolean language sql stable as $$
  select not exists (select 1 from t.impressao() d full join t.antes a using (tabela, grupo)
                      where d.n is distinct from a.n or d.impressao is distinct from a.impressao) $$;
