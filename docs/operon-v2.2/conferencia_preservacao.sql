-- ============================================================================
-- Operon · fase A · CONFERÊNCIA DE PRESERVAÇÃO (somente leitura, não altera nada)
--
-- Rodar no SQL Editor duas vezes: ANTES de executar a fase A e DEPOIS dela.
-- Guarde o resultado da primeira execução. As linhas "contagem" e "impressao" devem ser
-- idênticas nas duas execuções. Suspender as escritas de coleta e curadoria durante toda a
-- conferência, cópia e migração; nenhuma diferença é aceita nesta janela.
--
-- Referência lida pela Lovable em 24/12/2026 22:59 UTC (só leitura):
--   elegibilidade_participante · pendente   22   f6610334d1dfb6fcf72e612e04f3de06
--   contrapartida_estruturada · pendente    14   f0806a7fa99058c7e33c252169c70b17   (7 vigentes, 7 superadas)
--   contrapartida · pendente                49   ab437ede8c5f31c4b75434dfb3abcdf8
--   contrapartida · aprovado                 4   5e0f74cc2c5c88b0cdab58bf85155c2d
--   contrapartida · editado                  4   3fe9438e35f55e46f229f06ed9daea64
--   oe_extracao (todas)                    614   56550d0d914dcf982f7deeafbb06019d
--   oe_edital 158 · oe_rodada 139 · oe_documento 610 · oe_evento 242 · seguidores 6 · publicados 10
-- ============================================================================
with ext as (
  select campo, status, id,
         md5(concat_ws('|', id, edital_id, fonte_id, url_origem, campo, valor, trecho_origem, documento_id,
             pagina, confianca, status, revisado_por, extract(epoch from revisado_em), extract(epoch from created_at))) as h,
         (campo = 'contrapartida_estruturada' and valor ~ '"superado"\s*:\s*true') as superada
    from public.oe_extracao
)
select '1 impressao' as o_que, campo || ' · ' || status as item, count(*)::text as qtd,
       md5(string_agg(h, '' order by id)) as impressao
  from ext where campo in ('elegibilidade_participante','contrapartida_estruturada','contrapartida')
 group by campo, status
union all select '1 impressao', 'oe_extracao (todas)', count(*)::text, md5(string_agg(h, '' order by id)) from ext
union all select '2 contagem', 'contrapartidas estruturadas vigentes', count(*) filter (where campo='contrapartida_estruturada' and not superada)::text, '' from ext
union all select '2 contagem', 'contrapartidas estruturadas superadas', count(*) filter (where superada)::text, '' from ext
union all select '2 contagem', 'contrapartidas legadas', count(*) filter (where campo='contrapartida')::text, '' from ext
union all select '2 contagem', 'propostas de elegibilidade', count(*) filter (where campo='elegibilidade_participante')::text, '' from ext
union all select '2 contagem', 'propostas ja revisadas por humano', count(*)::text, '' from public.oe_extracao where revisado_por is not null
union all select '2 contagem', 'oe_edital', count(*)::text, md5(string_agg(md5(to_jsonb(x)::text), '' order by id)) from public.oe_edital x
union all select '2 contagem', 'oe_edital publicados', count(*)::text, '' from public.oe_edital where status_curadoria = 'publicado'
union all select '2 contagem', 'oe_rodada', count(*)::text,
       md5(string_agg(md5((to_jsonb(x) - array['etapa','data_oficial','hora_declarada','fuso_original','prazo_estado','rodada_id','valor_reais'])::text), '' order by id)) from public.oe_rodada x
union all select '2 contagem', 'oe_documento', count(*)::text, md5(string_agg(md5(to_jsonb(x)::text), '' order by id)) from public.oe_documento x
union all select '2 contagem', 'oe_evento', count(*)::text, md5(string_agg(md5(to_jsonb(x)::text), '' order by id)) from public.oe_evento x
union all select '2 contagem', 'oe_seguidor_edital', count(*)::text, '' from public.oe_seguidor_edital
-- o que a fase A cria: antes deve vir tudo "ausente"; depois, "presente" e vazio
union all select '3 fase A', 'tabelas oe_elegibilidade*', count(*)::text, coalesce(string_agg(table_name, ', ' order by table_name), 'ausentes')
  from information_schema.tables where table_schema='public' and (table_name like 'oe_elegibilidade%' or table_name='oe_proposta_decisao')
union all select '3 fase A', 'funcao oe_eleg_decidir', (to_regprocedure('public.oe_eleg_decidir(uuid,text,jsonb,jsonb,text,int)') is not null)::text, ''
union all select '3 fase A', 'funcao oe_contrapartida_decidir', (to_regprocedure('public.oe_contrapartida_decidir(uuid,text,jsonb,text,boolean)') is not null)::text, ''
union all select '3 fase A', 'restricao_ies aceita pendente_conflito', (pg_get_constraintdef(oid) like '%pendente_conflito%')::text, ''
  from pg_constraint where conrelid='public.oe_edital'::regclass and conname='oe_edital_restricao_ies_check'
-- o que a fase A NÃO pode ter ativado
union all select '4 nao ativado', 'fase B: bloqueio de publicacao', (to_regprocedure('public.oe_edital_bloqueia_publicacao()') is not null)::text, 'esperado: false'
union all select '4 nao ativado', 'fase C: papel operon_coletor', exists (select 1 from pg_roles where rolname='operon_coletor')::text, 'esperado: false'
union all select '4 nao ativado', 'triggers de decisao em oe_extracao', count(*)::text, 'esperado: 4 depois, 0 antes'
  from pg_trigger where not tgisinternal and tgrelid = 'public.oe_extracao'::regclass
order by 1, 2;
