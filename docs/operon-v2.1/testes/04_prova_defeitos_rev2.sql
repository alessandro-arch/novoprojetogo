-- Reproduz, no mesmo espelho de produção, os defeitos da REVISÃO 2 (arquivos originais do Hermes).
-- Cada caso abaixo "passa" quando o DEFEITO se manifesta.
\set ON_ERROR_STOP on
begin;
select t.caso('REV2-1 usuario comum CRIA e CONFIRMA classificacao em nome de outra pessoa', 'ok', 'authenticated', '00000000-0000-0000-0000-00000000a001', $q$
  insert into oe_elegibilidade (edital_id, tipo_participante, papel, natureza, estado, status, confirmado_por, confirmado_em)
  values ('00000000-0000-0000-0000-0000000000e1','ies','proponente','publica','nao_informado','confirmado','00000000-0000-0000-0000-00000000c001',now());
  select t.exige((select count(*) from oe_elegibilidade where status='confirmado') = 1) $q$, true);
select t.caso('REV2-2 usuario comum LE classificacao de edital nao publicado', 'ok', 'authenticated', '00000000-0000-0000-0000-00000000a001', $q$
  select t.exige((select count(*) from oe_elegibilidade where edital_id='00000000-0000-0000-0000-0000000000e1') = 1) $q$);
select t.caso('REV2-3 coletor NAO consegue gravar o titulo (RLS de producao barra o papel)', 'ok', 'operon_coletor', null, $q$
  with u as (update oe_edital set titulo='Titulo novo' where id='00000000-0000-0000-0000-0000000000e1' returning 1)
  select t.exige((select count(*) from u) = 0, 'o coletor conseguiu gravar') $q$);
select t.caso('REV2-4 coletor tem leitura concedida em profiles (dados pessoais)', 'ok', 'postgres', null, $q$
  select t.exige(has_table_privilege('operon_coletor','public.profiles','select')) $q$);
select t.caso('REV2-5 service_role apaga classificacao (privilegio padrao)', 'ok', 'postgres', null, $q$
  select t.exige(has_table_privilege('service_role','public.oe_elegibilidade','delete') and has_table_privilege('authenticated','public.oe_elegibilidade','truncate')) $q$);
select t.caso('REV2-6 permitido com forma proibida e aceito', 'ok', 'postgres', null, $q$
  insert into oe_elegibilidade (id, edital_id, tipo_participante, papel, natureza, estado, forma) values ('00000000-0000-0000-0000-000000000201','00000000-0000-0000-0000-0000000000e1','empresa','parceira','publica','permitido','proibida');
  insert into oe_elegibilidade_evidencia (elegibilidade_id) values ('00000000-0000-0000-0000-000000000201') $q$);
commit;
