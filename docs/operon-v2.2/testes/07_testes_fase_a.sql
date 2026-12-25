-- Testes da FASE A SOZINHA (fases B e C não aplicadas), sobre a cópia das propostas reais.
-- c001 e c002 = curadores; a001 = usuário comum; service_role = credencial atual do Hermes.
\set ON_ERROR_STOP on
begin;
create or replace view t.contra as
  select id, edital_id, status, revisado_por, valor, valor::jsonb as j, coalesce(valor::jsonb->>'superado','') = 'true' as superada
    from public.oe_extracao where campo = 'contrapartida_estruturada' and id in (select id from t.ids_antes);
grant select on t.contra to public;

-- ================= 1. PRESERVAÇÃO =================
select t.caso('PR1 as 22 propostas de elegibilidade continuam pendentes, em 7 editais', 'ok', 'postgres', null, $q$
  select t.exige((select count(*) = 22 and count(distinct edital_id) = 7 and bool_and(status = 'pendente' and revisado_por is null)
                    from oe_extracao where campo = 'elegibilidade_participante')) $q$);
select t.caso('PR2 contrapartidas estruturadas: 7 vigentes e 7 superadas, todas pendentes', 'ok', 'postgres', null, $q$
  select t.exige((select count(*) filter (where valor::jsonb->>'superado' = 'true') = 7
                     and count(*) filter (where coalesce(valor::jsonb->>'superado','') <> 'true') = 7
                     and bool_and(status = 'pendente') from oe_extracao where campo = 'contrapartida_estruturada')) $q$);
select t.caso('PR3 os 57 registros legados de contrapartida: 49 pendentes, 4 aprovados, 4 editados', 'ok', 'postgres', null, $q$
  select t.exige((select count(*) = 57 and count(*) filter (where status='pendente') = 49 and count(*) filter (where status='aprovado') = 4
                     and count(*) filter (where status='editado') = 4 and count(revisado_por) = 8 from oe_extracao where campo = 'contrapartida')) $q$);
select t.caso('PR4 a copia isolada das 22 + 14 propostas e identica a producao (mesma impressao digital)', 'ok', 'postgres', null, $q$
  select t.exige((select impressao from t.impressao() where grupo = 'elegibilidade_participante · pendente') = 'f6610334d1dfb6fcf72e612e04f3de06', 'elegibilidade difere da producao');
  select t.exige((select impressao from t.impressao() where grupo = 'contrapartida_estruturada · pendente') = 'f0806a7fa99058c7e33c252169c70b17', 'contrapartida estruturada difere da producao') $q$);
select t.caso('PR5 nenhuma linha de oe_extracao, oe_edital, oe_rodada, oe_documento, oe_evento ou seguidores mudou com a fase A (aplicada duas vezes)', 'ok', 'postgres', null, $q$
  select t.exige(t.igual_antes(), 'impressao digital mudou') $q$);
select t.caso('PR6 rodadas existentes ficam com as colunas novas vazias e as tabelas novas nascem vazias', 'ok', 'postgres', null, $q$
  select t.exige((select bool_and(etapa is null and rodada_id is null and prazo_estado is null and valor_reais is null) from oe_rodada));
  select t.exige((select count(*) from oe_elegibilidade) + (select count(*) from oe_elegibilidade_evidencia)
               + (select count(*) from oe_proposta_decisao) + (select count(*) from oe_elegibilidade_historico) = 0) $q$);

-- ================= 2. FASES B E C NÃO ATIVADAS =================
select t.caso('N1 fase B nao ativada: nao existe funcao nem trigger de bloqueio de publicacao', 'ok', 'postgres', null, $q$
  select t.exige(to_regprocedure('public.oe_edital_bloqueia_publicacao()') is null and to_regprocedure('public.oe_pendencias_publicacao(uuid,text)') is null);
  select t.exige((select count(*) from pg_trigger where not tgisinternal and tgrelid = 'public.oe_edital'::regclass and tgname <> 'oe_edital_touch') = 0) $q$);
select t.caso('N2 fase B nao ativada: curadora publica edital com proposta de restricao ainda pendente, como hoje', 'ok', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$
  update oe_edital set status_curadoria = 'publicado' where id = '00000000-0000-0000-0000-0000000000e4';
  select t.exige((select status_curadoria from oe_edital where id = '00000000-0000-0000-0000-0000000000e4') = 'publicado') $q$);
select t.caso('N3 fase C nao ativada: o papel operon_coletor nao existe e nenhuma politica o cita', 'ok', 'postgres', null, $q$
  select t.exige(not exists (select 1 from pg_roles where rolname = 'operon_coletor'));
  select t.exige(to_regprocedure('public.oe_edital_protege_valor_confirmado()') is null) $q$);
select t.caso('N4 em oe_extracao a fase A cria so os 4 triggers de protecao da decisao (restritos aos dois campos); nenhum em oe_documento nem oe_evento', 'ok', 'postgres', null, $q$
  select t.exige((select count(*) = 4 and bool_and(tgname like 'oe_extracao_%_decisao%') from pg_trigger where not tgisinternal and tgrelid = 'public.oe_extracao'::regclass));
  select t.exige((select bool_and(pg_get_triggerdef(oid) like '%elegibilidade_participante%contrapartida_estruturada%') from pg_trigger where not tgisinternal and tgrelid = 'public.oe_extracao'::regclass), 'trigger sem restricao de campo');
  select t.exige((select count(*) from pg_trigger where not tgisinternal and tgrelid in ('public.oe_documento'::regclass, 'public.oe_evento'::regclass)) = 0) $q$);

-- ================= 3. HERMES OPERACIONAL (credencial atual, service_role) =================
select t.caso('H1 Hermes grava edital, rodada, documento, evento e proposta, e atualiza proposta pendente e fonte, como hoje', 'ok', 'service_role', null, $q$
  insert into oe_edital (id, fonte_id, numero, ano, titulo, chave_externa, url_oficial) values ('00000000-0000-0000-0000-0000000009e1',(select id from oe_fonte where slug='finep'),'FINEP-NOVO',2027,'Chamada nova','finep-novo','https://www.finep.gov.br/novo');
  insert into oe_rodada (edital_id, ordem, prazo_fim, texto_original) values ('00000000-0000-0000-0000-0000000009e1',1,'2027-03-01T20:59:00Z','ate 01/03/2027');
  insert into oe_documento (id, edital_id, tipo, rotulo, url) values ('00000000-0000-0000-0000-0000000009d1','00000000-0000-0000-0000-0000000009e1','edital','Edital','https://www.finep.gov.br/novo.pdf');
  insert into oe_evento (edital_id, tipo, valor_novo, chave_dedup) values ('00000000-0000-0000-0000-0000000009e1','novo_edital','Chamada nova','novo-1');
  insert into oe_extracao (edital_id, campo, valor, trecho_origem, confianca) values ('00000000-0000-0000-0000-0000000009e1','elegibilidade_participante','{"tipo_participante":"empresa"}','empresas brasileiras','alta');
  update oe_extracao set valor = valor || ' ' where edital_id = '00000000-0000-0000-0000-0000000009e1' and status = 'pendente';
  update oe_rodada set prazo_fim = '2027-03-02T20:59:00Z' where edital_id = '00000000-0000-0000-0000-0000000009e1';
  update oe_edital set titulo = 'Chamada nova (retificada)', situacao = 'aberto' where id = '00000000-0000-0000-0000-0000000009e1';
  update oe_fonte set ultima_coleta_em = now(), falhas_seguidas = 0 where slug = 'finep' $q$);
select t.caso('H2 Hermes pode propor classificacao com evidencia na tabela nova (opcional), sem confirmar', 'ok', 'service_role', null, $q$
  insert into oe_elegibilidade (id, edital_id, tipo_participante, papel, natureza, estado, forma) values ('00000000-0000-0000-0000-000000000901','00000000-0000-0000-0000-0000000000e1','empresa','proponente','privada_com_fins_lucrativos','permitido','direta');
  insert into oe_elegibilidade_evidencia (elegibilidade_id, documento_id, item, trecho) values ('00000000-0000-0000-0000-000000000901','00000000-0000-0000-0000-0000000000d1','2.1','Sao elegiveis empresas brasileiras');
  select t.exige((select status = 'proposto' and confirmado_por is null from oe_elegibilidade where id = '00000000-0000-0000-0000-000000000901')) $q$);

-- preparo mantido: duas propostas novas do Hermes (edital publicado e2 e rascunho e1), decididas pela curadora
select t.caso('K1 (preparo) Hermes registra duas propostas novas depois da fase A', 'ok', 'service_role', null, $q$
  insert into oe_extracao (id, edital_id, campo, valor, trecho_origem, documento_id, confianca) values
   ('00000000-0000-0000-0000-0000000000b2','00000000-0000-0000-0000-0000000000e2','elegibilidade_participante',
    '{"tipo_participante":"empresa","papel":"proponente","natureza":"privada_com_fins_lucrativos","forma":"direta","estado":"permitido","condicao":"","evidencia":"Sao elegiveis empresas brasileiras com sede no pais","territorio":"Todo Brasil","item":"2.1"}',
    'Sao elegiveis empresas brasileiras','00000000-0000-0000-0000-0000000000d3','alta'),
   ('00000000-0000-0000-0000-0000000000b3','00000000-0000-0000-0000-0000000000e1','elegibilidade_participante',
    '{"tipo_participante":"ict","papel":"executora","natureza":"publica","forma":"direta","estado":"permitido","condicao":"","evidencia":"ICT publicas poderao ser executoras","item":"3.1"}',
    'ICT publicas poderao ser executoras','00000000-0000-0000-0000-0000000000d1','alta') $q$, true);
select t.caso('K2 (preparo) curadora aprova as duas pela funcao', 'ok', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$
  select oe_eleg_decidir('00000000-0000-0000-0000-0000000000b2','aprovar');
  select oe_eleg_decidir('00000000-0000-0000-0000-0000000000b3','aprovar') $q$, true);

-- ================= 4. PERMISSÕES EFETIVAS =================
select t.caso('PM1 usuario comum NAO decide proposta', '42501', 'authenticated', '00000000-0000-0000-0000-00000000a001', $q$
  select oe_eleg_decidir((select id from t.prop where status = 'pendente' order by id limit 1), 'aprovar') $q$);
select t.caso('PM2 visitante sem login nao executa a funcao de decisao', '42501', 'anon', null, $q$
  select oe_eleg_decidir((select id from t.prop where status = 'pendente' order by id limit 1), 'aprovar') $q$);
select t.caso('PM3 a credencial do coletor (service_role) nao executa a funcao de decisao', '42501', 'service_role', null, $q$
  select oe_eleg_decidir((select id from t.prop where status = 'pendente' order by id limit 1), 'aprovar') $q$);
select t.caso('PM4 usuario comum nao enxerga propostas, rascunhos, decisoes nem historico; ve so o confirmado de edital publicado', 'ok', 'authenticated', '00000000-0000-0000-0000-00000000a001', $q$
  select t.exige((select count(*) from oe_extracao) = 0, 've propostas do coletor');
  select t.exige((select count(*) from oe_proposta_decisao) = 0, 've decisoes');
  select t.exige((select count(*) from oe_elegibilidade_historico) = 0, 've historico');
  select t.exige((select count(*) = 1 and bool_and(edital_id = '00000000-0000-0000-0000-0000000000e2' and status = 'confirmado') from oe_elegibilidade), 'matriz visivel errada');
  select t.exige((select count(*) from oe_elegibilidade_evidencia) = 1, 'evidencias visiveis erradas') $q$);
select t.caso('PM5 usuario comum NAO altera proposta do coletor (nenhuma linha e atingida)', 'ok', 'authenticated', '00000000-0000-0000-0000-00000000a001', $q$
  update oe_extracao set status = 'aprovado', revisado_por = '00000000-0000-0000-0000-00000000a001' $q$, true);
select t.caso('PM5 as propostas reais continuam pendentes depois da tentativa', 'ok', 'postgres', null, $q$
  select t.exige((select count(*) from t.prop where status = 'pendente' and id in (select id from t.ids_antes)) = 22) $q$);
select t.caso('PM6 usuario comum NAO cria classificacao diretamente', '42501', 'authenticated', '00000000-0000-0000-0000-00000000a001', $q$
  insert into oe_elegibilidade (edital_id, tipo_participante, papel, natureza, estado) values ('00000000-0000-0000-0000-0000000000e2','ies','executora','publica','nao_informado') $q$);
select t.caso('PM7 visitante sem login nao le a matriz', '42501', 'anon', null, $q$ select count(*) from oe_elegibilidade $q$);
select t.caso('PM8 coletor NAO confirma classificacao, mesmo informando o usuario de um curador', '42501', 'service_role', null, $q$
  insert into oe_elegibilidade (edital_id, tipo_participante, papel, natureza, estado, status, confirmado_por, confirmado_em)
  values ('00000000-0000-0000-0000-0000000000e2','ies','executora','publica','nao_informado','confirmado','00000000-0000-0000-0000-00000000c001', now()) $q$);
select t.caso('PM9 coletor NAO altera classificacao confirmada pela curadoria', '42501', 'service_role', null, $q$
  update oe_elegibilidade set estado = 'proibido', forma = 'proibida' where edital_id = '00000000-0000-0000-0000-0000000000e2' $q$);
select t.caso('PM10 coletor NAO apaga evidencia', '42501', 'service_role', null, $q$ delete from oe_elegibilidade_evidencia $q$);
select t.caso('PM11 coletor NAO apaga classificacao', '42501', 'service_role', null, $q$ delete from oe_elegibilidade $q$);
select t.caso('PM12 coletor NAO escreve no registro de decisoes', '42501', 'service_role', null, $q$
  insert into oe_proposta_decisao (campo, extracao_id, edital_id, decisao, proposta) values ('elegibilidade_participante', gen_random_uuid(),'00000000-0000-0000-0000-0000000000e2','rejeitar','{}') $q$);
select t.caso('PM13 coletor NAO escreve no historico', '42501', 'service_role', null, $q$
  insert into oe_elegibilidade_historico (elegibilidade_id, edital_id, operacao, novo, executado_papel) select id, edital_id, 'alteracao', '{}', 'x' from oe_elegibilidade limit 1 $q$);
-- lacunas declaradas: só a fase C + nova credencial fecham. O teste REGISTRA que hoje é possível.
select t.caso('LACUNA-C2 (depende da fase C) com a chave atual o coletor AINDA consegue alterar campo curado de oe_edital', 'ok', 'service_role', null, $q$
  update oe_edital set objetivo = 'alterado pela coleta', status_curadoria = 'publicado' where id = '00000000-0000-0000-0000-0000000000e1' $q$);

-- ================= 5. DECISÃO ATÔMICA, COM VALIDAÇÃO, HISTÓRICO E AUTORIA =================
select t.caso('AT1 aprovar proposta real: classificacao confirmada + evidencia integral com documento + proposta revisada + decisao + historico, tudo de uma vez', 'ok', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$
  do $d$ declare x uuid; r jsonb; h text; e uuid; begin
    select id, md5(j::text) into x, h from t.prop where id in (select id from t.ids_antes) and j->>'tipo_participante'='empresa' and j->>'papel'='proponente' and j->>'estado'='permitido' order by id limit 1;
    r := oe_eleg_decidir(x, 'aprovar');
    e := (r->>'elegibilidade_id')::uuid;
    perform t.exige((select status='confirmado' and confirmado_por='00000000-0000-0000-0000-00000000c001' and confirmado_em is not null and territorio is null and territorio_declarado='Todo Brasil' from oe_elegibilidade where id=e), 'classificacao');
    perform t.exige((select count(*)=1 and bool_and(v.documento_id is not null and v.trecho = p.j->>'evidencia' and v.url like 'https://www.finep.gov.br/%')
                       from oe_elegibilidade_evidencia v, t.prop p where v.elegibilidade_id=e and p.id=x), 'evidencia');
    perform t.exige((select status='aprovado' and revisado_por='00000000-0000-0000-0000-00000000c001' and revisado_em is not null and md5(valor::jsonb::text)=h from oe_extracao where id=x), 'proposta original alterada');
    perform t.exige((select count(*)=1 and bool_and(decidido_por='00000000-0000-0000-0000-00000000c001' and proposta->>'status'='pendente' and elegibilidade_id=e) from oe_proposta_decisao where extracao_id=x), 'decisao');
    perform t.exige((select count(*)=1 from oe_elegibilidade_historico where elegibilidade_id=e and operacao='criacao' and executado_por='00000000-0000-0000-0000-00000000c001'
                       and aprovado_por='00000000-0000-0000-0000-00000000c001' and executado_papel='authenticated'), 'historico');
  end $d$ $q$);
select t.caso('AT2 corrigir com DUAS evidencias (documento e URL): as duas entram junto com a da proposta, a proposta vira editado e o motivo fica registrado', 'ok', 'authenticated', '00000000-0000-0000-0000-00000000c002', $q$
  do $d$ declare x uuid; ed uuid; d uuid; r jsonb; e uuid; begin
    select id, edital_id into x, ed from t.prop where id in (select id from t.ids_antes) and j->>'estado'='condicionado' order by id limit 1;
    select id into d from oe_documento where edital_id = ed order by id limit 1;
    r := oe_eleg_decidir(x, 'corrigir',
      jsonb_build_object('tipo_participante','empresa','papel','coexecutora','natureza','privada_com_fins_lucrativos','estado','condicionado','forma','condicionada','condicao','Somente em parceria com ICT'),
      jsonb_build_array(jsonb_build_object('documento_id', d, 'item', '4.2', 'trecho', 'A empresa coexecutora devera atuar em parceria com ICT'),
                        jsonb_build_object('url', 'https://www.finep.gov.br/retificacao-1.pdf', 'versao', '2', 'trecho', 'Retificacao: mantida a exigencia de parceria')),
      'Condicao reescrita conforme o item 4.2 e a retificacao 1');
    e := (r->>'elegibilidade_id')::uuid;
    perform t.exige((r->>'evidencias')::int = 3 and (select count(*) from oe_elegibilidade_evidencia where elegibilidade_id=e) = 3, 'evidencias: a da proposta e mantida e as duas informadas entram');
    perform t.exige((select confirmado_por='00000000-0000-0000-0000-00000000c002' and condicao='Somente em parceria com ICT' from oe_elegibilidade where id=e), 'autoria e do curador que decidiu');
    perform t.exige((select status='editado' from oe_extracao where id=x), 'status');
    perform t.exige((select motivo like 'Condicao reescrita%' and jsonb_array_length(evidencias)=3 and decidido_por='00000000-0000-0000-0000-00000000c002' from oe_proposta_decisao where extracao_id=x), 'decisao');
  end $d$ $q$);
select t.caso('AT3 atomicidade: a 2a evidencia e invalida, a funcao falha e NADA fica gravado (nem classificacao, nem a 1a evidencia, nem a revisao)', 'ok', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$
  do $d$ declare x uuid; ed uuid; falhou boolean := false; begin
    select id, edital_id into x, ed from t.prop where id in (select id from t.ids_antes) and j->>'tipo_participante'='ict' order by id limit 1;
    begin
      perform oe_eleg_decidir(x, 'corrigir',
        jsonb_build_object('tipo_participante','ict','papel','executora','natureza','publica','estado','permitido','forma','direta'),
        jsonb_build_array(jsonb_build_object('url','https://www.finep.gov.br/a.pdf','trecho','ICT publicas poderao ser executoras'),
                          jsonb_build_object('url','https://www.finep.gov.br/b.pdf','trecho','   ')),
        'Correcao com evidencia incompleta');
    exception when check_violation then falhou := true;
    end;
    perform t.exige(falhou, 'a funcao deveria ter falhado');
    perform t.exige((select count(*) from oe_elegibilidade where edital_id=ed) = 0, 'classificacao ficou gravada');
    perform t.exige((select count(*) from oe_elegibilidade_evidencia v join oe_elegibilidade g on g.id=v.elegibilidade_id where g.edital_id=ed) = 0, 'evidencia ficou gravada');
    perform t.exige((select status='pendente' and revisado_por is null from oe_extracao where id=x), 'proposta ficou revisada');
    perform t.exige((select count(*) from oe_proposta_decisao where extracao_id=x) = 0, 'decisao ficou gravada');
  end $d$ $q$);
select t.caso('AT4 estado afirmativo sem nenhuma evidencia e recusado pelo banco', '23514', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$
  insert into oe_extracao (id, edital_id, campo, valor, confianca) values ('00000000-0000-0000-0000-0000000000b9','00000000-0000-0000-0000-0000000000e3','elegibilidade_participante','{"tipo_participante":"empresa","papel":"proponente","natureza":"privada_com_fins_lucrativos","estado":"permitido","forma":"direta"}','baixa');
  select oe_eleg_decidir('00000000-0000-0000-0000-0000000000b9','aprovar') $q$);
select t.caso('AT5 proposta real da cooperativa (papel nao confirmado, analise pendente) NAO pode ser aprovada como veio', '23514', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$
  select oe_eleg_decidir((select id from t.prop where id in (select id from t.ids_antes) and j->>'tipo_participante'='outra' order by id limit 1), 'aprovar') $q$);
select t.caso('AT6 corrigir a cooperativa sem declarar a conferencia do papel e recusado', '23514', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$
  select oe_eleg_decidir((select id from t.prop where id in (select id from t.ids_antes) and j->>'tipo_participante'='outra' order by id limit 1), 'corrigir',
    '{"tipo_participante":"outra","papel":"parceira","natureza":"privada_sem_fins_lucrativos","estado":"permitido","forma":"direta","identificacao":"Cooperativa"}', null, 'Conferido no regulamento, item 3') $q$);
select t.caso('AT7 corrigir a cooperativa mantendo analise pendente e recusado: analise pendente nao se confirma', '23514', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$
  select oe_eleg_decidir((select id from t.prop where id in (select id from t.ids_antes) and j->>'tipo_participante'='outra' order by id limit 1), 'corrigir',
    '{"tipo_participante":"outra","papel":"parceira","natureza":"privada_sem_fins_lucrativos","estado":"pendente_analise","identificacao":"Cooperativa","papel_conferido":true}', null, 'Conferido no regulamento, item 3') $q$);
select t.caso('AT8 tipo "outra" sem identificacao explicita e recusado', '23514', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$
  select oe_eleg_decidir((select id from t.prop where id in (select id from t.ids_antes) and j->>'tipo_participante'='outra' order by id limit 1), 'corrigir',
    '{"tipo_participante":"outra","papel":"parceira","natureza":"privada_sem_fins_lucrativos","estado":"permitido","forma":"direta","identificacao":"  ","observacao":"","papel_conferido":true}', null, 'Conferido no regulamento, item 3') $q$);
select t.caso('AT9 cooperativa com papel conferido, natureza, estado e identificacao entra na matriz como "outra"', 'ok', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$
  do $d$ declare x uuid; r jsonb; begin
    select id into x from t.prop where id in (select id from t.ids_antes) and j->>'tipo_participante'='outra' order by id limit 1;
    r := oe_eleg_decidir(x, 'corrigir',
      '{"tipo_participante":"outra","papel":"parceira","natureza":"privada_sem_fins_lucrativos","estado":"permitido","forma":"direta","identificacao":"Cooperativa de produtores (Lei 5.764/1971)","papel_conferido":true}',
      null, 'Papel de parceira conferido no regulamento, item 3');
    perform t.exige((select resultado->>'identificacao' like 'Cooperativa%' from oe_proposta_decisao where extracao_id=x), 'identificacao');
    perform t.exige((select tipo_participante='outra' and status='confirmado' and identificacao like 'Cooperativa de produtores%' from oe_elegibilidade where id=(r->>'elegibilidade_id')::uuid), 'matriz');
  end $d$ $q$);
select t.caso('AT10 ICT privada com fins lucrativos e recusada tambem pela funcao de decisao', '23514', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$
  select oe_eleg_decidir((select id from t.prop where id in (select id from t.ids_antes) and j->>'tipo_participante'='ict' order by id limit 1), 'corrigir',
    '{"tipo_participante":"ict","papel":"executora","natureza":"privada_com_fins_lucrativos","estado":"permitido","forma":"direta"}', null, 'Tentativa de classificar ICT com fins lucrativos') $q$);
select t.caso('AT11 natureza nao informada com estado conclusivo e recusada', '23514', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$
  select oe_eleg_decidir((select id from t.prop where id in (select id from t.ids_antes) and j->>'estado'='permitido' and j->>'tipo_participante'='empresa' order by id limit 1), 'corrigir',
    '{"tipo_participante":"empresa","papel":"proponente","natureza":"nao_informado","estado":"permitido","forma":"direta"}', null, 'Natureza deixada em branco de proposito') $q$);
select t.caso('AT12 a mesma proposta nao e decidida duas vezes', 'PT409', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$
  select oe_eleg_decidir('00000000-0000-0000-0000-0000000000b2', 'rejeitar', null, null, 'Segunda decisao sobre a mesma proposta') $q$);
select t.caso('AT13 rejeitar sem motivo e recusado', '22023', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$
  select oe_eleg_decidir((select id from t.prop where id in (select id from t.ids_antes) and status='pendente' order by id limit 1), 'rejeitar') $q$);
select t.caso('AT14 rejeitar com motivo: proposta descartada e preservada, nenhuma classificacao criada, decisao registrada', 'ok', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$
  do $d$ declare x uuid; ed uuid; h text; begin
    select id, edital_id, md5(j::text) into x, ed, h from t.prop where id in (select id from t.ids_antes) and status='pendente' order by id limit 1;
    perform oe_eleg_decidir(x, 'rejeitar', null, null, 'Trecho citado nao trata de elegibilidade');
    perform t.exige((select status='descartado' and md5(valor::jsonb::text)=h from oe_extracao where id=x), 'proposta');
    perform t.exige((select count(*) from oe_elegibilidade where edital_id=ed) = 0, 'criou classificacao');
    perform t.exige((select elegibilidade_id is null and decisao='rejeitar' and proposta->>'valor' is not null from oe_proposta_decisao where extracao_id=x), 'decisao');
  end $d$ $q$);
select t.caso('AT15 a funcao so decide elegibilidade: contrapartida estruturada e recusada', '22023', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$
  select oe_eleg_decidir((select id from oe_extracao where campo='contrapartida_estruturada' order by id limit 1), 'rejeitar', null, null, 'Nao e proposta de elegibilidade') $q$);
select t.caso('AT16 evidencia com documento de OUTRO edital e recusada tambem pela funcao', '23514', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$
  select oe_eleg_decidir((select id from t.prop where id in (select id from t.ids_antes) and j->>'estado'='permitido' and j->>'tipo_participante'='empresa' order by id limit 1), 'corrigir',
    '{"tipo_participante":"empresa","papel":"proponente","natureza":"privada_com_fins_lucrativos","estado":"permitido","forma":"direta"}',
    '[{"documento_id":"00000000-0000-0000-0000-0000000000d1","trecho":"Sao elegiveis empresas brasileiras"}]', 'Evidencia apontando documento de outro edital') $q$);
select t.caso('AT17 chave ja confirmada no edital nao recebe uma segunda classificacao confirmada', '23505', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$
  insert into oe_extracao (id, edital_id, campo, valor, trecho_origem, documento_id, confianca) values ('00000000-0000-0000-0000-0000000000b8','00000000-0000-0000-0000-0000000000e2','elegibilidade_participante',
    '{"tipo_participante":"empresa","papel":"proponente","natureza":"privada_com_fins_lucrativos","forma":"direta","estado":"permitido","evidencia":"Empresas podem propor"}','Empresas podem propor','00000000-0000-0000-0000-0000000000d3','alta');
  select oe_eleg_decidir('00000000-0000-0000-0000-0000000000b8','aprovar') $q$);
select t.caso('AT18 curador NAO fabrica registro de decisao sem a decisao de verdade', '42501', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$
  insert into oe_proposta_decisao (campo, extracao_id, edital_id, decisao, motivo, proposta, decidido_por)
  select 'elegibilidade_participante', id, edital_id, 'rejeitar', 'Registro avulso, sem decisao', '{}', '00000000-0000-0000-0000-00000000c002' from t.prop where status='pendente' order by id limit 1 $q$);
select t.caso('AT19 ninguem altera o registro de decisao', '42501', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$ update oe_proposta_decisao set motivo = 'outro' $q$);
select t.caso('AT20 ninguem apaga o registro de decisao', '42501', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$ delete from oe_proposta_decisao $q$);
select t.caso('AT21 analise pendente nao e confirmada nem por gravacao direta na tabela', '23514', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$
  insert into oe_elegibilidade (edital_id, tipo_participante, papel, natureza, estado, status) values ('00000000-0000-0000-0000-0000000000e3','empresa','parceira','privada_com_fins_lucrativos','pendente_analise','confirmado') $q$);
select t.caso('AT22 gravacao interna de classificacao afirmativa sem evidencia e desfeita no COMMIT (validacao DEFERRED)', '23514', 'postgres', '00000000-0000-0000-0000-00000000c001', $q$
  insert into oe_elegibilidade (edital_id, tipo_participante, papel, natureza, estado, forma, status) values ('00000000-0000-0000-0000-0000000000e3','empresa','parceira','privada_com_fins_lucrativos','permitido','direta','confirmado') $q$);
select t.caso('AT23 historico das decisoes mantidas: criacao com executor e aprovador humanos, lido so pela curadoria', 'ok', 'authenticated', '00000000-0000-0000-0000-00000000c002', $q$
  select t.exige((select count(*) = 2 and bool_and(executado_por = '00000000-0000-0000-0000-00000000c001' and aprovado_por = '00000000-0000-0000-0000-00000000c001'
                    and novo->>'status' = 'confirmado') from oe_elegibilidade_historico), 'historico');
  select t.exige((select count(*) = 2 and bool_and(decidido_por = '00000000-0000-0000-0000-00000000c001') from oe_proposta_decisao), 'decisoes') $q$);

-- ================= 7. [RF-01] DECISÃO SÓ PELO FLUXO ATÔMICO, TAMBÉM PELA API DIRETA =================
select t.caso('BY1 curadora NAO aprova proposta de elegibilidade gravando direto em oe_extracao (API direta)', '42501', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$
  update oe_extracao set status = 'aprovado', revisado_por = '00000000-0000-0000-0000-00000000c001', revisado_em = now()
   where id = (select id from t.prop where id in (select id from t.ids_antes) order by id limit 1) $q$);
select t.caso('BY2 curadora NAO aprova contrapartida estruturada gravando direto em oe_extracao', '42501', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$
  update oe_extracao set status = 'aprovado', revisado_por = '00000000-0000-0000-0000-00000000c001', revisado_em = now()
   where id = (select id from t.contra where not superada order by id limit 1) $q$);
select t.caso('BY3 curadora NAO descarta nem edita proposta direto (qualquer saida de "pendente" exige o fluxo)', '42501', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$
  update oe_extracao set status = 'descartado' where id = (select id from t.prop where id in (select id from t.ids_antes) order by id limit 1) $q$);
select t.caso('BY4 curadora NAO carimba revisor em proposta ainda pendente', '42501', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$
  update oe_extracao set revisado_por = '00000000-0000-0000-0000-00000000c001' where id = (select id from t.prop where id in (select id from t.ids_antes) order by id limit 1) $q$);
select t.caso('BY5 curadora NAO cria proposta ja aprovada', '42501', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$
  insert into oe_extracao (edital_id, campo, valor, confianca, status, revisado_por, revisado_em)
  values ('00000000-0000-0000-0000-0000000000e3','elegibilidade_participante','{}','baixa','aprovado','00000000-0000-0000-0000-00000000c001', now()) $q$);
select t.caso('BY6 contorno por troca de campo (renomeia, aprova, renomeia de volta) e barrado', '42501', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$
  do $d$ declare x uuid; begin
    select id into x from t.prop where id in (select id from t.ids_antes) order by id limit 1;
    update oe_extracao set campo = 'outro_campo' where id = x;
    update oe_extracao set status = 'aprovado', revisado_por = '00000000-0000-0000-0000-00000000c001', revisado_em = now() where id = x;
    update oe_extracao set campo = 'elegibilidade_participante' where id = x;
  end $d$ $q$);
select t.caso('BY7 curadora NAO confirma classificacao gravando direto na matriz (insercao)', '42501', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$
  insert into oe_elegibilidade (edital_id, tipo_participante, papel, natureza, estado, forma, status) values ('00000000-0000-0000-0000-0000000000e3','empresa','parceira','privada_com_fins_lucrativos','permitido','direta','confirmado') $q$);
select t.caso('BY8 curadora NAO confirma classificacao gravando direto na matriz (atualizacao de um rascunho proprio)', '42501', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$
  insert into oe_elegibilidade (id, edital_id, tipo_participante, papel, natureza, estado, forma) values ('00000000-0000-0000-0000-000000000911','00000000-0000-0000-0000-0000000000e3','empresa','parceira','privada_com_fins_lucrativos','permitido','direta');
  insert into oe_elegibilidade_evidencia (elegibilidade_id, url, trecho) values ('00000000-0000-0000-0000-000000000911','https://exemplo.test/e3.pdf','Empresas podem ser parceiras');
  update oe_elegibilidade set status = 'confirmado' where id = '00000000-0000-0000-0000-000000000911' $q$);
select t.caso('BY9 curadora NAO altera classificacao ja confirmada gravando direto', '42501', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$
  update oe_elegibilidade set estado = 'proibido', forma = 'proibida' where edital_id = '00000000-0000-0000-0000-0000000000e2' and status = 'confirmado' $q$);
select t.caso('BY10 curadora NAO junta evidencia a classificacao confirmada fora de uma decisao', '42501', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$
  insert into oe_elegibilidade_evidencia (elegibilidade_id, url, trecho)
  select id, 'https://exemplo.test/x.pdf', 'evidencia avulsa' from oe_elegibilidade where edital_id = '00000000-0000-0000-0000-0000000000e2' and status = 'confirmado' $q$);
select t.caso('BY11 proposta decidida e imutavel para a curadoria: nao muda o texto', '42501', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$
  update oe_extracao set valor = '{}' where id = '00000000-0000-0000-0000-0000000000b2' $q$);
select t.caso('BY12 proposta decidida nao volta a pendente pela API', '42501', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$
  update oe_extracao set status = 'pendente', revisado_por = null, revisado_em = null where id = '00000000-0000-0000-0000-0000000000b2' $q$);
select t.caso('BY13 proposta decidida nao e apagada pela curadoria', '42501', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$
  delete from oe_extracao where id = '00000000-0000-0000-0000-0000000000b2' $q$);
select t.caso('BY14 coletor (chave atual) NAO marca proposta de elegibilidade como aprovada', '42501', 'service_role', null, $q$
  update oe_extracao set status = 'aprovado' where id = (select id from t.prop where id in (select id from t.ids_antes) order by id limit 1) $q$);
select t.caso('BY15 coletor NAO marca contrapartida estruturada como aprovada, mesmo informando um curador como revisor', '42501', 'service_role', null, $q$
  update oe_extracao set status = 'aprovado', revisado_por = '00000000-0000-0000-0000-00000000c001', revisado_em = now()
   where id = (select id from t.contra where not superada order by id limit 1) $q$);
select t.caso('BY16 coletor NAO altera, NAO reabre e NAO apaga proposta ja decidida', 'ok', 'postgres', null, $q$
  do $d$ declare k int := 0; s text; begin
    foreach s in array array[
      $s$update oe_extracao set valor = '{"estado":"proibido"}' where id = '00000000-0000-0000-0000-0000000000b2'$s$,
      $s$update oe_extracao set status = 'pendente', revisado_por = null, revisado_em = null where id = '00000000-0000-0000-0000-0000000000b2'$s$,
      $s$delete from oe_extracao where id = '00000000-0000-0000-0000-0000000000b2'$s$] loop
      begin
        set local role service_role; execute s; reset role;
      exception when insufficient_privilege then reset role; k := k + 1;
      end;
    end loop;
    perform t.exige(k = 3, 'tentativas barradas: ' || k);
  end $d$ $q$);
select t.caso('BY17 edital com proposta decidida nao e excluido, nem pelo coletor (a decisao nao some por cascata)', '23503', 'service_role', null, $q$
  delete from oe_edital where id = '00000000-0000-0000-0000-0000000000e2' $q$);
select t.caso('BY18 segunda barreira (COMMIT): proposta revisada sem registro de decisao correspondente nao fica gravada', '23514', 'postgres', '00000000-0000-0000-0000-00000000c001', $q$
  update oe_extracao set status = 'aprovado', revisado_por = '00000000-0000-0000-0000-00000000c001', revisado_em = now()
   where id = (select id from t.prop where id in (select id from t.ids_antes) order by id limit 1) $q$);
select t.caso('BY19 ninguem escreve no registro de decisoes pela API: curadora 42501', '42501', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$
  insert into oe_proposta_decisao (campo, extracao_id, edital_id, decisao, proposta, resultado, decidido_por)
  select 'contrapartida_estruturada', id, edital_id, 'aprovar', '{}', '{}', '00000000-0000-0000-0000-00000000c002' from t.contra where not superada order by id limit 1 $q$);
select t.caso('BY20 usuario comum, visitante e coletor nao executam a decisao de contrapartida', 'ok', 'postgres', null, $q$
  select t.exige(not has_function_privilege('anon', 'public.oe_contrapartida_decidir(uuid,text,jsonb,text,boolean)', 'execute')
             and not has_function_privilege('service_role', 'public.oe_contrapartida_decidir(uuid,text,jsonb,text,boolean)', 'execute')
             and not has_function_privilege('anon', 'public.oe_eleg_decidir(uuid,text,jsonb,jsonb,text,int)', 'execute')
             and not has_function_privilege('service_role', 'public.oe_eleg_decidir(uuid,text,jsonb,jsonb,text,int)', 'execute')) $q$);
select t.caso('BY21 usuario comum autenticado executa mas e recusado pela funcao de contrapartida', '42501', 'authenticated', '00000000-0000-0000-0000-00000000a001', $q$
  select oe_contrapartida_decidir((select id from t.contra where not superada order by id limit 1), 'aprovar', null, null, true) $q$);
select t.caso('BY22 Hermes segue criando, enriquecendo e apagando proposta PENDENTE dos dois campos protegidos', 'ok', 'service_role', null, $q$
  insert into oe_extracao (id, edital_id, campo, valor, confianca) values
    ('00000000-0000-0000-0000-0000000000c5','00000000-0000-0000-0000-0000000000e3','elegibilidade_participante','{"tipo_participante":"ies"}','media'),
    ('00000000-0000-0000-0000-0000000000c6','00000000-0000-0000-0000-0000000000e3','contrapartida_estruturada','{"formato":"estruturado_v1"}','media');
  update oe_extracao set valor = '{"tipo_participante":"ies","papel":"executora"}', confianca = 'alta', pagina = 3 where id = '00000000-0000-0000-0000-0000000000c5';
  update oe_extracao set valor = '{"formato":"estruturado_v1","motivo_lacuna":"aguarda anexo"}' where id = '00000000-0000-0000-0000-0000000000c6';
  delete from oe_extracao where id in ('00000000-0000-0000-0000-0000000000c5','00000000-0000-0000-0000-0000000000c6') $q$);
select t.caso('BY23 a tela de curadoria atual segue aprovando os demais campos e a contrapartida legada, como hoje', 'ok', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$
  update oe_extracao set status = 'aprovado', revisado_por = '00000000-0000-0000-0000-00000000c001', revisado_em = now()
   where id = (select id from oe_extracao where campo = 'contrapartida' and status = 'pendente' order by id limit 1);
  update oe_extracao set status = 'editado', revisado_por = '00000000-0000-0000-0000-00000000c001', revisado_em = now()
   where id = '00000000-0000-0000-0000-0000000000b1' $q$);

-- ================= 8. [RF-02] EVIDÊNCIA EM MATRIZ CONFIRMADA SÓ COM REVISÃO HUMANA =================
select t.caso('EV1 coletor (chave atual) NAO acrescenta evidencia a classificacao confirmada', '42501', 'service_role', null, $q$
  insert into oe_elegibilidade_evidencia (elegibilidade_id, url, trecho)
  select id, 'https://exemplo.test/novo.pdf', 'trecho juntado depois da confirmacao' from oe_elegibilidade where edital_id = '00000000-0000-0000-0000-0000000000e2' and status = 'confirmado' $q$);
select t.caso('EV2 (preparo) coletor propoe classificacao na matriz com DUAS evidencias, ainda sem revisao', 'ok', 'service_role', null, $q$
  insert into oe_elegibilidade (id, edital_id, tipo_participante, papel, natureza, estado, forma) values ('00000000-0000-0000-0000-0000000009c1','00000000-0000-0000-0000-0000000000e3','ies','executora','publica','permitido','direta');
  insert into oe_elegibilidade_evidencia (elegibilidade_id, url, item, trecho) values
    ('00000000-0000-0000-0000-0000000009c1','https://exemplo.test/e3.pdf','3.1','IES publicas poderao ser executoras'),
    ('00000000-0000-0000-0000-0000000009c1','https://exemplo.test/e3-anexo.pdf','A.2','Anexo: lista de IES executoras');
  insert into oe_extracao (id, edital_id, campo, valor, trecho_origem, url_origem, confianca) values ('00000000-0000-0000-0000-0000000000c7','00000000-0000-0000-0000-0000000000e3','elegibilidade_participante',
    '{"tipo_participante":"ies","papel":"executora","natureza":"publica","forma":"direta","estado":"permitido","evidencia":"IES publicas poderao ser executoras","item":"3.1"}','IES publicas poderao ser executoras','https://exemplo.test/e3.pdf','alta') $q$, true);
select t.caso('EV3 decidir sem declarar a conferencia das evidencias ja juntadas pela coleta e recusado', '23514', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$
  select oe_eleg_decidir('00000000-0000-0000-0000-0000000000c7', 'aprovar') $q$);
select t.caso('EV4 declarar numero diferente do que existe tambem e recusado', '23514', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$
  select oe_eleg_decidir('00000000-0000-0000-0000-0000000000c7', 'aprovar', null, null, null, 1) $q$);
select t.caso('EV5 coletor junta uma 3a evidencia depois que a curadora viu duas: a decisao com "2 conferidas" e recusada', '23514', 'postgres', null, $q$
  set local role service_role;
  insert into oe_elegibilidade_evidencia (elegibilidade_id, url, trecho) values ('00000000-0000-0000-0000-0000000009c1','https://exemplo.test/tardia.pdf','evidencia tardia');
  reset role;
  select set_config('request.jwt.claims', '{"role":"authenticated","sub":"00000000-0000-0000-0000-00000000c001"}', true);
  set local role authenticated;
  select oe_eleg_decidir('00000000-0000-0000-0000-0000000000c7', 'aprovar', null, null, null, 2) $q$);
select t.caso('EV6 com as 2 evidencias previas conferidas: classificacao confirmada e a decisao guarda as 3 evidencias (2 da coleta, 1 da proposta)', 'ok', 'authenticated', '00000000-0000-0000-0000-00000000c002', $q$
  do $d$ declare r jsonb; begin
    r := oe_eleg_decidir('00000000-0000-0000-0000-0000000000c7', 'aprovar', null, null, null, 2);
    perform t.exige((r->>'elegibilidade_id') = '00000000-0000-0000-0000-0000000009c1' and (r->>'evidencias_previas')::int = 2, 'retorno');
    perform t.exige((select status = 'confirmado' and confirmado_por = '00000000-0000-0000-0000-00000000c002' from oe_elegibilidade where id = '00000000-0000-0000-0000-0000000009c1'), 'matriz');
    perform t.exige((select jsonb_array_length(evidencias) = 3 and (resultado->>'previas_conferidas')::int = 2
                        and (select count(*) from jsonb_array_elements(evidencias) e where e->>'origem' = 'previa_coletor') = 2
                       from oe_proposta_decisao where extracao_id = '00000000-0000-0000-0000-0000000000c7'), 'decisao');
  end $d$ $q$, true);
select t.caso('EV7 depois de confirmada, o coletor nao junta evidencia nem altera a classificacao', 'ok', 'postgres', null, $q$
  do $d$ declare k int := 0; begin
    begin set local role service_role;
      insert into oe_elegibilidade_evidencia (elegibilidade_id, url, trecho) values ('00000000-0000-0000-0000-0000000009c1','https://exemplo.test/z.pdf','depois');
      reset role;
    exception when insufficient_privilege then reset role; k := k + 1; end;
    begin set local role service_role;
      update oe_elegibilidade set estado = 'proibido', forma = 'proibida' where id = '00000000-0000-0000-0000-0000000009c1';
      reset role;
    exception when insufficient_privilege then reset role; k := k + 1; end;
    perform t.exige(k = 2, 'barradas: ' || k);
    perform t.exige((select count(*) from oe_elegibilidade_evidencia where elegibilidade_id = '00000000-0000-0000-0000-0000000009c1') = 3, 'evidencias');
  end $d$ $q$);
select t.caso('EV8 coletor segue juntando evidencia a classificacao ainda PROPOSTA (fica aguardando revisao)', 'ok', 'service_role', null, $q$
  insert into oe_elegibilidade (id, edital_id, tipo_participante, papel, natureza, estado) values ('00000000-0000-0000-0000-0000000009c2','00000000-0000-0000-0000-0000000000e3','ies','parceira','publica','nao_informado');
  insert into oe_elegibilidade_evidencia (elegibilidade_id, url, trecho) values ('00000000-0000-0000-0000-0000000009c2','https://exemplo.test/e3.pdf','IES parceiras') $q$);
select t.caso('LACUNA-S1 sessao valida de um curador e indistinguivel no banco: risco de credencial administrativa de contas, nao testada para obter sessao', 'ok', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$
  select oe_eleg_decidir((select id from t.prop where id in (select id from t.ids_antes) and j->>'tipo_participante'='empresa' and j->>'estado'='permitido' order by id limit 1), 'aprovar') $q$);
select t.caso('LACUNA-C1 (depende da fase C) com a chave atual o coletor AINDA marca como aprovada proposta dos DEMAIS campos (ex.: contrapartida legada)', 'ok', 'service_role', null, $q$
  update oe_extracao set status = 'aprovado' where id = (select id from oe_extracao where campo = 'contrapartida' and status = 'pendente' order by id limit 1) $q$);
select t.caso('LACUNA-C3 (depende da fase C) com a chave atual o coletor AINDA reescreve o texto de proposta pendente e le tudo; por isso toda proposta passa por revisao humana', 'ok', 'service_role', null, $q$
  update oe_extracao set valor = '{"estado":"permitido"}' where id = (select id from t.prop where id in (select id from t.ids_antes) order by id limit 1);
  select t.exige((select count(*) from oe_proposta_decisao) >= 1 and (select count(*) from profiles) >= 1, 'leitura') $q$);

select t.caso('LACUNA-C-DOC chave atual ainda permite alterar metadados do documento referenciado por evidencia confirmada (a evidencia e o registro de decisao nao mudam)', 'ok', 'service_role', null, $q$
  update oe_documento set url='https://exemplo.test/documento-mudado.pdf',hash_sha256=repeat('a',64) where id='00000000-0000-0000-0000-0000000000d3';
  select t.exige((select url='https://exemplo.test/documento-mudado.pdf' from oe_documento where id='00000000-0000-0000-0000-0000000000d3'));
  select t.exige((select count(*) from oe_elegibilidade_evidencia where documento_id='00000000-0000-0000-0000-0000000000d3')=1);
  select t.exige((select count(*) from oe_proposta_decisao where extracao_id='00000000-0000-0000-0000-0000000000b2')=1) $q$);

-- ================= 9. [RF-03] TERRITÓRIO: AUSENTE = DESCONHECIDO =================
select t.caso('TE1 vocabulario: so "nacional" e siglas de UF sao reconhecidos; o resto e desconhecido', 'ok', 'postgres', null, $q$
  select t.exige(oe_territorio_normaliza('Todo Brasil') = 'nacional' and oe_territorio_normaliza('qualquer UF') = 'nacional' and oe_territorio_normaliza('Território nacional') = 'nacional');
  select t.exige(oe_territorio_normaliza('mg, es') = 'ES,MG' and oe_territorio_normaliza('ES') = 'ES');
  select t.exige(oe_territorio_normaliza('') is null and oe_territorio_normaliza(null) is null and oe_territorio_normaliza('Regiao Sudeste') is null
             and oe_territorio_normaliza('XX') is null and oe_territorio_normaliza('sem_exigencia') is null) $q$);
select t.caso('TE2 proposta real diz "Todo Brasil" sem evidencia de territorio: aprovada, o territorio fica DESCONHECIDO e o texto declarado e preservado', 'ok', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$
  do $d$ declare x uuid; r jsonb; begin
    select id into x from t.prop where id in (select id from t.ids_antes) and j->>'tipo_participante'='empresa' and j->>'papel'='proponente' and j->>'estado'='permitido' order by id limit 1;
    r := oe_eleg_decidir(x, 'aprovar');
    perform t.exige(r->>'territorio' is null and (r->>'territorio_desconhecido_por_falta_de_evidencia')::boolean and r->>'territorio_declarado' = 'Todo Brasil', 'retorno');
    perform t.exige((select territorio is null and territorio_declarado = 'Todo Brasil' from oe_elegibilidade where id = (r->>'elegibilidade_id')::uuid), 'matriz');
    perform t.exige((select count(*) from oe_elegibilidade where territorio = 'nacional') = 0, 'filtro nacional autorizado sem evidencia');
  end $d$ $q$);
select t.caso('TE3 curadora informa "nacional" sem evidencia explicita de territorio: recusado', '23514', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$
  select oe_eleg_decidir((select id from t.prop where id in (select id from t.ids_antes) and j->>'tipo_participante'='empresa' and j->>'papel'='proponente' and j->>'estado'='permitido' order by id limit 1),
    'corrigir', '{"territorio":"nacional"}', null, 'Abrangencia nacional informada sem trecho') $q$);
select t.caso('TE4 "nacional" com evidencia explicita (aspecto territorio) e gravado, e a evidencia fica vinculada', 'ok', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$
  do $d$ declare x uuid; ed uuid; d uuid; r jsonb; e uuid; begin
    select id, edital_id into x, ed from t.prop where id in (select id from t.ids_antes) and j->>'tipo_participante'='empresa' and j->>'papel'='proponente' and j->>'estado'='permitido' order by id limit 1;
    select id into d from oe_documento where edital_id = ed order by id limit 1;
    r := oe_eleg_decidir(x, 'corrigir', '{"territorio":"Todo Brasil"}',
           jsonb_build_array(jsonb_build_object('aspecto','territorio','documento_id',d,'item','2.3','trecho','Poderao participar empresas sediadas em qualquer unidade da Federacao')),
           'Abrangencia nacional comprovada no item 2.3');
    e := (r->>'elegibilidade_id')::uuid;
    perform t.exige((select territorio = 'nacional' and territorio_declarado = 'Todo Brasil' from oe_elegibilidade where id = e), 'matriz');
    perform t.exige((select count(*) filter (where aspecto = 'territorio') = 1 and count(*) filter (where aspecto = 'elegibilidade') = 1 from oe_elegibilidade_evidencia where elegibilidade_id = e), 'evidencias');
  end $d$ $q$);
select t.caso('TE5 restricao por papel preservada: coexecutora restrita ao ES (com evidencia) nao muda a proponente do mesmo edital, que segue desconhecida', 'ok', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$
  do $d$ declare ed uuid; xp uuid; xc uuid; d uuid; begin
    select p.edital_id into ed from t.prop p where p.id in (select id from t.ids_antes) and p.j->>'tipo_participante'='empresa' and p.j->>'estado'='permitido'
     group by p.edital_id having count(*) filter (where p.j->>'papel'='proponente') = 1 and count(*) filter (where p.j->>'papel'='coexecutora') = 1 order by 1 limit 1;
    select id into xp from t.prop where edital_id = ed and j->>'tipo_participante'='empresa' and j->>'papel'='proponente';
    select id into xc from t.prop where edital_id = ed and j->>'tipo_participante'='empresa' and j->>'papel'='coexecutora';
    select id into d from oe_documento where edital_id = ed order by id limit 1;
    perform oe_eleg_decidir(xp, 'aprovar');
    perform oe_eleg_decidir(xc, 'corrigir', '{"territorio":"es"}',
      jsonb_build_array(jsonb_build_object('aspecto','territorio','documento_id',d,'trecho','A coexecutora devera ter sede no Estado do Espirito Santo')), 'Restricao territorial da coexecutora, item 4.1');
    perform t.exige((select territorio from oe_elegibilidade where edital_id = ed and papel = 'coexecutora') = 'ES', 'coexecutora');
    perform t.exige((select territorio is null from oe_elegibilidade where edital_id = ed and papel = 'proponente'), 'proponente herdou territorio');
  end $d$ $q$);
select t.caso('TE6 territorio em texto livre que o banco nao reconhece e recusado na correcao (nao vira nacional nem some em silencio)', '22023', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$
  select oe_eleg_decidir((select id from t.prop where id in (select id from t.ids_antes) and j->>'tipo_participante'='empresa' and j->>'papel'='proponente' and j->>'estado'='permitido' order by id limit 1),
    'corrigir', '{"territorio":"Regiao Sudeste"}', '[{"aspecto":"territorio","url":"https://www.finep.gov.br/x.pdf","trecho":"Regiao Sudeste"}]', 'Territorio em texto livre') $q$);
select t.caso('TE7 a regra vale no banco, nao so na funcao: classificacao confirmada com territorio e sem evidencia de territorio e desfeita no COMMIT', '23514', 'postgres', '00000000-0000-0000-0000-00000000c001', $q$
  insert into oe_elegibilidade (id, edital_id, tipo_participante, papel, natureza, estado, forma, territorio, status) values ('00000000-0000-0000-0000-000000000921','00000000-0000-0000-0000-0000000000e3','empresa','proponente','privada_com_fins_lucrativos','permitido','direta','nacional','confirmado');
  insert into oe_elegibilidade_evidencia (elegibilidade_id, url, trecho) values ('00000000-0000-0000-0000-000000000921','https://exemplo.test/e3.pdf','Empresas podem propor') $q$);
select t.caso('TE8 texto livre nao entra na coluna de filtro, nem como proposta do coletor', '23514', 'service_role', null, $q$
  insert into oe_elegibilidade (edital_id, tipo_participante, papel, natureza, estado, territorio) values ('00000000-0000-0000-0000-0000000000e3','empresa','proponente','privada_com_fins_lucrativos','nao_informado','Todo Brasil') $q$);
select t.caso('TE9 proposta que traz a propria evidencia de territorio (formato futuro do coletor) e aprovada como nacional', 'ok', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$
  do $d$ declare r jsonb; begin
    insert into oe_extracao (id, edital_id, campo, valor, trecho_origem, url_origem, confianca) values ('00000000-0000-0000-0000-0000000000c8','00000000-0000-0000-0000-0000000000e3','elegibilidade_participante',
      '{"tipo_participante":"empresa","papel":"proponente","natureza":"privada_com_fins_lucrativos","forma":"direta","estado":"permitido","evidencia":"Empresas podem propor","territorio":"Todo Brasil","territorio_evidencia":{"url":"https://exemplo.test/e3.pdf","item":"1.2","trecho":"Chamada de abrangencia nacional"}}',
      'Empresas podem propor','https://exemplo.test/e3.pdf','alta');
    r := oe_eleg_decidir('00000000-0000-0000-0000-0000000000c8', 'aprovar');
    perform t.exige(r->>'territorio' = 'nacional' and (r->>'evidencias')::int = 2, 'retorno ' || r::text);
  end $d$ $q$);
select t.caso('TE10 evidencia de territorio nao substitui a evidencia de elegibilidade', '23514', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$
  insert into oe_extracao (id, edital_id, campo, valor, url_origem, confianca) values ('00000000-0000-0000-0000-0000000000c9','00000000-0000-0000-0000-0000000000e3','elegibilidade_participante',
    '{"tipo_participante":"empresa","papel":"proponente","natureza":"privada_com_fins_lucrativos","forma":"direta","estado":"permitido","territorio":"nacional","territorio_evidencia":{"url":"https://exemplo.test/e3.pdf","trecho":"Chamada de abrangencia nacional"}}',
    'https://exemplo.test/e3.pdf','alta');
  select oe_eleg_decidir('00000000-0000-0000-0000-0000000000c9', 'aprovar') $q$);
select t.caso('TE11 usuario comum nao ve territorio proposto: so a matriz confirmada de edital publicado, onde o territorio e nulo (desconhecido)', 'ok', 'authenticated', '00000000-0000-0000-0000-00000000a001', $q$
  select t.exige((select count(*) = 1 and bool_and(territorio is null and territorio_declarado = 'Todo Brasil') from oe_elegibilidade), 'matriz visivel') $q$);

select t.caso('TE12 qualquer evidencia rotulada como territorio nao autoriza nacional: o trecho deve declarar nacional ou qualquer UF', '23514', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$
  select oe_eleg_decidir((select id from t.prop where id in (select id from t.ids_antes) and j->>'tipo_participante'='empresa' and j->>'papel'='proponente' and j->>'estado'='permitido' order by id limit 1),
    'corrigir', '{"territorio":"nacional"}', '[{"aspecto":"territorio","url":"https://www.finep.gov.br/x.pdf","trecho":"Somente empresas sediadas no Espirito Santo"}]', 'Territorio nacional com trecho estadual') $q$);

-- ================= 10. [RF-04] A MATRIZ CONFIRMADA MANTÉM CONDIÇÕES, IDENTIFICAÇÃO E EVIDÊNCIAS =================
select t.caso('MA1 aprovar proposta real: as condicoes aplicaveis da proposta ficam na matriz, item a item', 'ok', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$
  do $d$ declare x uuid; r jsonb; begin
    select id into x from t.prop where id in (select id from t.ids_antes) and j->>'tipo_participante'='empresa' and j->>'estado'='permitido' and jsonb_array_length(j->'condicoes_aplicaveis') >= 2 order by id limit 1;
    r := oe_eleg_decidir(x, 'aprovar');
    perform t.exige((select g.condicoes_aplicaveis = p.j->'condicoes_aplicaveis' and jsonb_array_length(g.condicoes_aplicaveis) >= 2
                       from oe_elegibilidade g, t.prop p where g.id = (r->>'elegibilidade_id')::uuid and p.id = x), 'condicoes');
    perform t.exige((select resultado->'condicoes_aplicaveis' = (select j->'condicoes_aplicaveis' from t.prop where id = x) from oe_proposta_decisao where extracao_id = x), 'decisao');
  end $d$ $q$);
select t.caso('MA2 cooperativa do Anexo 7 corrigida: identificacao, condicao, condicoes aplicaveis e a evidencia do Anexo 7 ficam na matriz', 'ok', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$
  do $d$ declare x uuid; r jsonb; e uuid; begin
    select id into x from t.prop where id in (select id from t.ids_antes) and j->>'tipo_participante'='outra' and j #>> '{documento,legenda}' like 'Anexo 7%';
    r := oe_eleg_decidir(x, 'corrigir',
      '{"natureza":"privada_sem_fins_lucrativos","estado":"condicionado","forma":"condicionada","identificacao":"Cooperativa","papel_conferido":true}',
      null, 'Papel de parceira conferido no Anexo 7 do regulamento');
    e := (r->>'elegibilidade_id')::uuid;
    perform t.exige((select identificacao = 'Cooperativa' and condicao like 'parceria OBRIGAT%' and jsonb_array_length(condicoes_aplicaveis) = 3 and status = 'confirmado'
                       from oe_elegibilidade where id = e), 'matriz');
    perform t.exige((select count(*) = 1 and bool_and(v.documento_id = (p.j->>'documento_id')::uuid and v.trecho = p.j->>'evidencia' and v.pagina is null)
                       from oe_elegibilidade_evidencia v, t.prop p where v.elegibilidade_id = e and p.id = x), 'evidencia do Anexo 7');
  end $d$ $q$);
select t.caso('MA3 a correcao so muda o que a curadora informou: nada do resto da proposta se perde', 'ok', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$
  do $d$ declare x uuid; r jsonb; begin
    select id into x from t.prop where id in (select id from t.ids_antes) and j->>'tipo_participante'='empresa' and j->>'estado'='permitido' and jsonb_array_length(j->'condicoes_aplicaveis') >= 2 order by id limit 1;
    r := oe_eleg_decidir(x, 'corrigir', '{"estado":"condicionado","forma":"condicionada","condicao":"Somente com contrapartida financeira"}', null, 'Estado ajustado para condicionado');
    perform t.exige((select g.condicoes_aplicaveis = p.j->'condicoes_aplicaveis' and g.tipo_participante = p.j->>'tipo_participante' and g.papel = p.j->>'papel'
                        and g.natureza = p.j->>'natureza' and g.estado = 'condicionado' and g.territorio_declarado = p.j->>'territorio'
                       from oe_elegibilidade g, t.prop p where g.id = (r->>'elegibilidade_id')::uuid and p.id = x), 'campos herdados');
    perform t.exige((select count(*) from oe_elegibilidade_evidencia where elegibilidade_id = (r->>'elegibilidade_id')::uuid) = 1, 'evidencia da proposta mantida');
  end $d$ $q$);
select t.caso('MA4 dois participantes "outra" diferentes no mesmo edital, papel e natureza coexistem; o mesmo participante nao se repete', 'ok', 'postgres', '00000000-0000-0000-0000-00000000c001', $q$
  do $d$ declare ok boolean := false; begin
    insert into oe_elegibilidade (id, edital_id, tipo_participante, papel, natureza, estado, identificacao) values
      ('00000000-0000-0000-0000-000000000931','00000000-0000-0000-0000-0000000000e3','outra','parceira','privada_sem_fins_lucrativos','nao_informado','Cooperativa'),
      ('00000000-0000-0000-0000-000000000932','00000000-0000-0000-0000-0000000000e3','outra','parceira','privada_sem_fins_lucrativos','nao_informado','Organizacao social');
    begin
      insert into oe_elegibilidade (edital_id, tipo_participante, papel, natureza, estado, identificacao) values ('00000000-0000-0000-0000-0000000000e3','outra','parceira','privada_sem_fins_lucrativos','nao_informado',' cooperativa ');
    exception when unique_violation then ok := true; end;
    perform t.exige(ok, 'duplicata aceita');
  end $d$ $q$);
select t.caso('MA5 "outra" nao e confirmada sem identificacao, nem por gravacao interna', '23514', 'postgres', '00000000-0000-0000-0000-00000000c001', $q$
  insert into oe_elegibilidade (id, edital_id, tipo_participante, papel, natureza, estado, forma, status) values ('00000000-0000-0000-0000-000000000933','00000000-0000-0000-0000-0000000000e3','outra','parceira','privada_sem_fins_lucrativos','permitido','direta','confirmado');
  insert into oe_elegibilidade_evidencia (elegibilidade_id, url, trecho) values ('00000000-0000-0000-0000-000000000933','https://exemplo.test/e3.pdf','x') $q$);
select t.caso('MA6 evidencias de condicao e de identificacao entram com o aspecto proprio; lista de condicoes invalida e recusada', 'ok', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$
  do $d$ declare x uuid; r jsonb; falhou boolean := false; begin
    select id into x from t.prop where id in (select id from t.ids_antes) and j->>'tipo_participante'='outra' and j #>> '{documento,legenda}' like 'Anexo 7%';
    begin
      perform oe_eleg_decidir(x, 'corrigir', '{"natureza":"privada_sem_fins_lucrativos","estado":"condicionado","forma":"condicionada","identificacao":"Cooperativa","papel_conferido":true,"condicoes_aplicaveis":"texto solto"}', null, 'Lista de condicoes invalida');
    exception when invalid_parameter_value then falhou := true; end;
    perform t.exige(falhou, 'lista invalida aceita');
    r := oe_eleg_decidir(x, 'corrigir', '{"natureza":"privada_sem_fins_lucrativos","estado":"condicionado","forma":"condicionada","identificacao":"Cooperativa","papel_conferido":true}',
      '[{"aspecto":"condicao","url":"https://www.finep.gov.br/anexo6.odt","trecho":"A parceria com cooperativa e obrigatoria"},{"aspecto":"identificacao","url":"https://www.finep.gov.br/reg.odt","trecho":"cooperativas, nos termos da Lei 5.764/1971"}]',
      'Condicao e identificacao comprovadas nos anexos');
    perform t.exige((select count(*) = 3 and count(*) filter (where aspecto = 'condicao') = 1 and count(*) filter (where aspecto = 'identificacao') = 1
                       from oe_elegibilidade_evidencia where elegibilidade_id = (r->>'elegibilidade_id')::uuid), 'aspectos');
  end $d$ $q$);

-- ================= 11. [RF-05] REVISÃO DA CONTRAPARTIDA ESTRUTURADA, NO PRÓPRIO oe_extracao =================
select t.caso('CP1 aprovar contrapartida vigente real: status, revisor e data no oe_extracao; texto intocado; nulos e lacuna preservados; decisao registrada; nenhuma estrutura paralela', 'ok', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$
  do $d$ declare x uuid; h text; r jsonb; begin
    select id, md5(valor) into x, h from t.contra where not superada and j->>'motivo_lacuna' is not null and j->'percentual' = 'null' order by id limit 1;
    r := oe_contrapartida_decidir(x, 'aprovar', null, null, true);
    perform t.exige(r->>'status_proposta' = 'aprovado' and r->'lacunas_preservadas' ? 'motivo_lacuna', 'retorno ' || r::text);
    perform t.exige((select status = 'aprovado' and revisado_por = '00000000-0000-0000-0000-00000000c001' and revisado_em is not null and md5(valor) = h from oe_extracao where id = x), 'oe_extracao');
    perform t.exige((select campo = 'contrapartida_estruturada' and decisao = 'aprovar' and decidido_por = '00000000-0000-0000-0000-00000000c001' and elegibilidade_id is null
                        and resultado->'percentual' = 'null' and resultado->'valor_minimo' = 'null' and resultado->>'motivo_lacuna' is not null
                        and md5(proposta->>'valor') = h and proposta->>'status' = 'pendente'
                       from oe_proposta_decisao where extracao_id = x), 'decisao');
    perform t.exige((select count(*) from oe_elegibilidade) = 3, 'criou linha na matriz');
  end $d$ $q$);
select t.caso('CP2 sem declarar a conferencia dos documentos e das pendencias, nao aprova', '23514', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$
  select oe_contrapartida_decidir((select id from t.contra where not superada order by id limit 1), 'aprovar') $q$);
select t.caso('CP3 proposta SUPERADA nao e aprovada, corrigida nem rejeitada: as 7 superadas reais sao recusadas nas tres decisoes', 'ok', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$
  do $d$ declare x uuid; k int := 0; dz text; begin
    for x in select id from t.contra where superada loop
      foreach dz in array array['aprovar','corrigir','rejeitar'] loop
        begin
          perform oe_contrapartida_decidir(x, dz, case when dz = 'corrigir' then '{"exigencia":"obrigatoria"}'::jsonb end, 'Tentativa de revisar proposta superada', true);
        exception when sqlstate 'PT409' then k := k + 1; end;
      end loop;
    end loop;
    perform t.exige(k = 21, 'recusas: ' || k);
    perform t.exige((select count(*) = 7 and bool_and(status = 'pendente' and revisado_por is null) from t.contra where superada), 'superadas alteradas');
  end $d$ $q$);
select t.caso('CP4 zero, texto e negativo nao entram no lugar de numero desconhecido', 'ok', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$
  do $d$ declare x uuid; k int := 0; c text; begin
    select id into x from t.contra where not superada order by id limit 1;
    foreach c in array array['{"percentual":0}','{"valor_minimo":0}','{"percentual":"10%"}','{"valor_minimo":-5}'] loop
      begin perform oe_contrapartida_decidir(x, 'corrigir', c::jsonb, 'Numero informado pela curadoria', true);
      exception when check_violation then k := k + 1; end;
    end loop;
    perform t.exige(k = 4, 'recusas: ' || k);
  end $d$ $q$);
select t.caso('CP5 lacuna declarada nao e apagada sem a evidencia nova que a resolve', '23514', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$
  select oe_contrapartida_decidir((select id from t.contra where not superada and j->>'motivo_lacuna' is not null order by id limit 1), 'corrigir',
    '{"percentual":12.5,"motivo_lacuna":null}', 'Percentual informado sem novo trecho', true) $q$);
select t.caso('CP6 lacuna dos limites nao e apagada sem a evidencia dos limites (edital FINEP-1171625)', '23514', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$
  select oe_contrapartida_decidir((select id from t.contra where not superada and j->>'motivo_lacuna_limites' is not null order by id limit 1), 'corrigir',
    '{"motivo_lacuna_limites":null}', 'Limites dados como comprovados sem trecho', true) $q$);
select t.caso('CP7 corrigir com a evidencia nova: status editado, so o campo corrigido muda, os demais nulos continuam nulos e o texto original fica no registro da decisao', 'ok', 'authenticated', '00000000-0000-0000-0000-00000000c002', $q$
  do $d$ declare x uuid; ed uuid; d uuid; orig text; j0 jsonb; r jsonb; begin
    select id, edital_id, valor, j into x, ed, orig, j0 from t.contra where not superada and j->>'motivo_lacuna' is not null and j->'percentual' = 'null' order by id limit 1;
    select id into d from oe_documento where edital_id = ed order by id limit 1;
    r := oe_contrapartida_decidir(x, 'corrigir',
      jsonb_build_object('percentual', 12.5, 'motivo_lacuna', null,
        'evidencias', (j0->'evidencias') || jsonb_build_array(jsonb_build_object('trecho','Faixa 1: contrapartida minima de 12,5%','documento_id',d,'item','Anexo 1, tabela 1'))),
      'Percentual localizado na tabela 1 do Anexo 1', true);
    perform t.exige(r->>'status_proposta' = 'editado', 'retorno');
    perform t.exige((select status = 'editado' and revisado_por = '00000000-0000-0000-0000-00000000c002'
                        and (valor::jsonb->>'percentual')::numeric = 12.5 and valor::jsonb->'valor_minimo' = 'null' and valor::jsonb->'faixas_de_faturamento' = 'null'
                        and valor::jsonb->'excecoes' = j0->'excecoes' and valor::jsonb->'limites' = j0->'limites' and valor::jsonb->'participantes_aplicaveis' = j0->'participantes_aplicaveis'
                        and valor::jsonb->'limites_evidencia' = j0->'limites_evidencia' and valor::jsonb->>'formato' = 'estruturado_v1'
                       from oe_extracao where id = x), 'oe_extracao');
    perform t.exige((select proposta->>'valor' = orig and motivo like 'Percentual localizado%' and resultado->>'percentual' = '12.5'
                        and jsonb_array_length(evidencias) = jsonb_array_length(j0->'evidencias') + 1 and decidido_por = '00000000-0000-0000-0000-00000000c002'
                       from oe_proposta_decisao where extracao_id = x), 'decisao guarda o original');
  end $d$ $q$);
select t.caso('CP8 a correcao nao reabre proposta como superada nem troca o formato', 'ok', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$
  do $d$ declare x uuid; k int := 0; c text; begin
    select id into x from t.contra where not superada order by id limit 1;
    foreach c in array array['{"superado":true}','{"formato":"livre"}','{"sucessora_id":"x"}'] loop
      begin perform oe_contrapartida_decidir(x, 'corrigir', c::jsonb, 'Tentativa de mudar campo de controle', true);
      exception when invalid_parameter_value then k := k + 1; end;
    end loop;
    perform t.exige(k = 3, 'recusas: ' || k);
  end $d$ $q$);
select t.caso('CP9 evidencia com documento de OUTRO edital e recusada', '23514', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$
  select oe_contrapartida_decidir((select id from t.contra where not superada order by id limit 1), 'corrigir',
    '{"evidencias":[{"trecho":"Contrapartida obrigatoria","documento_id":"00000000-0000-0000-0000-0000000000d1"}]}', 'Evidencia de outro edital', true) $q$);
select t.caso('CP10 sem nenhuma evidencia com documento real do edital, nao aprova', '23514', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$
  insert into oe_extracao (id, edital_id, campo, valor, confianca) values ('00000000-0000-0000-0000-0000000000ca','00000000-0000-0000-0000-0000000000e3','contrapartida_estruturada',
    '{"formato":"estruturado_v1","exigencia":"obrigatoria","percentual":null,"evidencias":[{"trecho":"Contrapartida obrigatoria","documento_url":"https://exemplo.test/e3.pdf"}]}','media');
  select oe_contrapartida_decidir('00000000-0000-0000-0000-0000000000ca', 'aprovar', null, null, true) $q$);
select t.caso('CP11 rejeitar com motivo: descartada, texto preservado, decisao registrada; sem motivo e recusado', 'ok', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$
  do $d$ declare x uuid; h text; falhou boolean := false; begin
    select id, md5(valor) into x, h from t.contra where not superada order by id limit 1;
    begin perform oe_contrapartida_decidir(x, 'rejeitar'); exception when invalid_parameter_value then falhou := true; end;
    perform t.exige(falhou, 'rejeitou sem motivo');
    perform oe_contrapartida_decidir(x, 'rejeitar', null, 'Trecho nao trata de contrapartida');
    perform t.exige((select status = 'descartado' and md5(valor) = h from oe_extracao where id = x), 'proposta');
    perform t.exige((select decisao = 'rejeitar' and resultado is null from oe_proposta_decisao where extracao_id = x), 'decisao');
  end $d$ $q$);
select t.caso('CP12 a mesma contrapartida nao e decidida duas vezes', 'PT409', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$
  do $d$ declare x uuid; begin
    select id into x from t.contra where not superada order by id limit 1;
    perform oe_contrapartida_decidir(x, 'aprovar', null, null, true);
    perform oe_contrapartida_decidir(x, 'rejeitar', null, 'Segunda decisao sobre a mesma proposta');
  end $d$ $q$);
select t.caso('CP13 cada funcao decide so o seu campo: contrapartida legada e elegibilidade sao recusadas aqui', 'ok', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$
  do $d$ declare k int := 0; x uuid; begin
    for x in select id from oe_extracao where campo = 'contrapartida' and status = 'pendente' order by id limit 1 loop
      begin perform oe_contrapartida_decidir(x, 'aprovar', null, null, true); exception when invalid_parameter_value then k := k + 1; end;
    end loop;
    for x in select id from t.prop where status = 'pendente' order by id limit 1 loop
      begin perform oe_contrapartida_decidir(x, 'aprovar', null, null, true); exception when invalid_parameter_value then k := k + 1; end;
    end loop;
    perform t.exige(k = 2, 'recusas: ' || k);
  end $d$ $q$);
select t.caso('CP14 as 7 vigentes reais sao aprovadas uma a uma, independentes da elegibilidade; as 22 propostas de elegibilidade seguem pendentes', 'ok', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$
  do $d$ declare x uuid; begin
    for x in select id from t.contra where not superada loop perform oe_contrapartida_decidir(x, 'aprovar', null, null, true); end loop;
    perform t.exige((select count(*) from t.contra where not superada and status = 'aprovado') = 7, 'vigentes');
    perform t.exige((select count(*) from t.contra where superada and status = 'pendente') = 7, 'superadas');
    perform t.exige((select count(*) from t.prop where id in (select id from t.ids_antes) and status = 'pendente') = 22, 'elegibilidades');
    perform t.exige((select count(*) from oe_proposta_decisao where campo = 'contrapartida_estruturada') = 7, 'decisoes');
  end $d$ $q$);
select t.caso('CP15 usuario comum nao le o registro de decisoes de contrapartida nem as propostas', 'ok', 'authenticated', '00000000-0000-0000-0000-00000000a001', $q$
  select t.exige((select count(*) from oe_proposta_decisao) = 0 and (select count(*) from oe_extracao) = 0) $q$);

select t.caso('CP16 proposta superada nao e reaberta por troca do JSON nem por apagar e recriar, inclusive pelo coletor atual', 'ok', 'postgres', null, $q$
  do $d$ declare x uuid; k int:=0; r text; begin
    select id into x from t.contra where superada order by id limit 1;
    foreach r in array array['authenticated','service_role'] loop
      perform set_config('request.jwt.claims',case when r='authenticated' then '{"sub":"00000000-0000-0000-0000-00000000c001"}' else '{}' end,true);
      begin
        execute format('set local role %I',r);
        update oe_extracao set valor = '{"formato":"estruturado_v1","superado":false}' where id=x;
        reset role;
      exception when insufficient_privilege then reset role; k:=k+1; end;
      begin
        execute format('set local role %I',r);
        delete from oe_extracao where id=x;
        reset role;
      exception when insufficient_privilege then reset role; k:=k+1; end;
    end loop;
    perform t.exige(k=4,'contornos barrados: '||k);
  end $d$ $q$);

-- ================= 12. NADA DO QUE EXISTIA MUDOU DEPOIS DOS TESTES =================
select t.caso('PR7 depois de todos os testes, as 22 + 14 + 57 linhas originais seguem identicas', 'ok', 'postgres', null, $q$
  select t.exige(t.igual_antes(), 'impressao digital mudou') $q$);
commit;
