-- Testes da FASE A SOZINHA (fases B e C não aplicadas), sobre a cópia das propostas reais.
-- c001 e c002 = curadores; a001 = usuário comum; service_role = credencial atual do Hermes.
\set ON_ERROR_STOP on
begin;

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
               + (select count(*) from oe_elegibilidade_decisao) + (select count(*) from oe_elegibilidade_historico) = 0) $q$);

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
select t.caso('N4 a fase A nao cria trigger em oe_extracao, oe_documento nem oe_evento', 'ok', 'postgres', null, $q$
  select t.exige((select count(*) from pg_trigger where not tgisinternal
                   and tgrelid in ('public.oe_extracao'::regclass, 'public.oe_documento'::regclass, 'public.oe_evento'::regclass)) = 0) $q$);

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
  select t.exige((select count(*) from oe_elegibilidade_decisao) = 0, 've decisoes');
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
  insert into oe_elegibilidade_decisao (extracao_id, edital_id, decisao, proposta) values (gen_random_uuid(),'00000000-0000-0000-0000-0000000000e2','aprovar','{}') $q$);
select t.caso('PM13 coletor NAO escreve no historico', '42501', 'service_role', null, $q$
  insert into oe_elegibilidade_historico (elegibilidade_id, edital_id, operacao, novo, executado_papel) select id, edital_id, 'alteracao', '{}', 'x' from oe_elegibilidade limit 1 $q$);
-- lacunas declaradas: só a fase C + nova credencial fecham. O teste REGISTRA que hoje é possível.
select t.caso('LACUNA-C1 (depende da fase C) com a chave atual o coletor AINDA consegue marcar proposta como aprovada em oe_extracao', 'ok', 'service_role', null, $q$
  update oe_extracao set status = 'aprovado' where id = (select id from t.prop where status = 'pendente' order by id limit 1);
  select t.exige((select count(*) from t.prop where status = 'aprovado' and id in (select id from t.ids_antes)) = 1);
  select t.exige((select count(*) from oe_elegibilidade where status = 'confirmado') = 2, 'mas isso nao cria classificacao confirmada') $q$);
select t.caso('LACUNA-C2 (depende da fase C) com a chave atual o coletor AINDA consegue alterar campo curado de oe_edital', 'ok', 'service_role', null, $q$
  update oe_edital set objetivo = 'alterado pela coleta', status_curadoria = 'publicado' where id = '00000000-0000-0000-0000-0000000000e1' $q$);

-- ================= 5. DECISÃO ATÔMICA, COM VALIDAÇÃO, HISTÓRICO E AUTORIA =================
select t.caso('AT1 aprovar proposta real: classificacao confirmada + evidencia integral com documento + proposta revisada + decisao + historico, tudo de uma vez', 'ok', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$
  do $d$ declare x uuid; r jsonb; h text; e uuid; begin
    select id, md5(j::text) into x, h from t.prop where id in (select id from t.ids_antes) and j->>'tipo_participante'='empresa' and j->>'papel'='proponente' and j->>'estado'='permitido' order by id limit 1;
    r := oe_eleg_decidir(x, 'aprovar');
    e := (r->>'elegibilidade_id')::uuid;
    perform t.exige((select status='confirmado' and confirmado_por='00000000-0000-0000-0000-00000000c001' and confirmado_em is not null and territorio='Todo Brasil' from oe_elegibilidade where id=e), 'classificacao');
    perform t.exige((select count(*)=1 and bool_and(v.documento_id is not null and v.trecho = p.j->>'evidencia' and v.url like 'https://www.finep.gov.br/%')
                       from oe_elegibilidade_evidencia v, t.prop p where v.elegibilidade_id=e and p.id=x), 'evidencia');
    perform t.exige((select status='aprovado' and revisado_por='00000000-0000-0000-0000-00000000c001' and revisado_em is not null and md5(valor::jsonb::text)=h from oe_extracao where id=x), 'proposta original alterada');
    perform t.exige((select count(*)=1 and bool_and(decidido_por='00000000-0000-0000-0000-00000000c001' and proposta->>'status'='pendente' and elegibilidade_id=e) from oe_elegibilidade_decisao where extracao_id=x), 'decisao');
    perform t.exige((select count(*)=1 from oe_elegibilidade_historico where elegibilidade_id=e and operacao='criacao' and executado_por='00000000-0000-0000-0000-00000000c001'
                       and aprovado_por='00000000-0000-0000-0000-00000000c001' and executado_papel='authenticated'), 'historico');
  end $d$ $q$);
select t.caso('AT2 corrigir com DUAS evidencias (documento e URL): as duas entram, a proposta vira editado e o motivo fica registrado', 'ok', 'authenticated', '00000000-0000-0000-0000-00000000c002', $q$
  do $d$ declare x uuid; ed uuid; d uuid; r jsonb; e uuid; begin
    select id, edital_id into x, ed from t.prop where id in (select id from t.ids_antes) and j->>'estado'='condicionado' order by id limit 1;
    select id into d from oe_documento where edital_id = ed order by id limit 1;
    r := oe_eleg_decidir(x, 'corrigir',
      jsonb_build_object('tipo_participante','empresa','papel','coexecutora','natureza','privada_com_fins_lucrativos','estado','condicionado','forma','condicionada','condicao','Somente em parceria com ICT','territorio','BR'),
      jsonb_build_array(jsonb_build_object('documento_id', d, 'item', '4.2', 'trecho', 'A empresa coexecutora devera atuar em parceria com ICT'),
                        jsonb_build_object('url', 'https://www.finep.gov.br/retificacao-1.pdf', 'versao', '2', 'trecho', 'Retificacao: mantida a exigencia de parceria')),
      'Condicao reescrita conforme o item 4.2 e a retificacao 1');
    e := (r->>'elegibilidade_id')::uuid;
    perform t.exige((r->>'evidencias')::int = 2 and (select count(*) from oe_elegibilidade_evidencia where elegibilidade_id=e) = 2, 'evidencias');
    perform t.exige((select confirmado_por='00000000-0000-0000-0000-00000000c002' and condicao='Somente em parceria com ICT' from oe_elegibilidade where id=e), 'autoria e do curador que decidiu');
    perform t.exige((select status='editado' from oe_extracao where id=x), 'status');
    perform t.exige((select motivo like 'Condicao reescrita%' and jsonb_array_length(evidencias)=2 and decidido_por='00000000-0000-0000-0000-00000000c002' from oe_elegibilidade_decisao where extracao_id=x), 'decisao');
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
    perform t.exige((select count(*) from oe_elegibilidade_decisao where extracao_id=x) = 0, 'decisao ficou gravada');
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
    perform t.exige((select classificacao->>'identificacao' like 'Cooperativa%' from oe_elegibilidade_decisao where extracao_id=x), 'identificacao');
    perform t.exige((select tipo_participante='outra' and status='confirmado' from oe_elegibilidade where id=(r->>'elegibilidade_id')::uuid), 'matriz');
  end $d$ $q$);
select t.caso('AT10 ICT privada com fins lucrativos e recusada tambem pela funcao de decisao', '23514', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$
  select oe_eleg_decidir((select id from t.prop where id in (select id from t.ids_antes) and j->>'tipo_participante'='ict' order by id limit 1), 'corrigir',
    '{"tipo_participante":"ict","papel":"executora","natureza":"privada_com_fins_lucrativos","estado":"permitido","forma":"direta"}', null, 'Tentativa de classificar ICT com fins lucrativos') $q$);
select t.caso('AT11 natureza nao informada com estado conclusivo e recusada', '23514', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$
  select oe_eleg_decidir((select id from t.prop where id in (select id from t.ids_antes) and j->>'estado'='permitido' and j->>'tipo_participante'='empresa' order by id limit 1), 'corrigir',
    '{"tipo_participante":"empresa","papel":"proponente","natureza":"nao_informado","estado":"permitido","forma":"direta"}', null, 'Natureza deixada em branco de proposito') $q$);
select t.caso('AT12 a mesma proposta nao e decidida duas vezes', '55000', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$
  select oe_eleg_decidir('00000000-0000-0000-0000-0000000000b2', 'rejeitar', null, null, 'Segunda decisao sobre a mesma proposta') $q$);
select t.caso('AT13 rejeitar sem motivo e recusado', '22023', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$
  select oe_eleg_decidir((select id from t.prop where id in (select id from t.ids_antes) and status='pendente' order by id limit 1), 'rejeitar') $q$);
select t.caso('AT14 rejeitar com motivo: proposta descartada e preservada, nenhuma classificacao criada, decisao registrada', 'ok', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$
  do $d$ declare x uuid; ed uuid; h text; begin
    select id, edital_id, md5(j::text) into x, ed, h from t.prop where id in (select id from t.ids_antes) and status='pendente' order by id limit 1;
    perform oe_eleg_decidir(x, 'rejeitar', null, null, 'Trecho citado nao trata de elegibilidade');
    perform t.exige((select status='descartado' and md5(valor::jsonb::text)=h from oe_extracao where id=x), 'proposta');
    perform t.exige((select count(*) from oe_elegibilidade where edital_id=ed) = 0, 'criou classificacao');
    perform t.exige((select elegibilidade_id is null and decisao='rejeitar' and proposta->>'valor' is not null from oe_elegibilidade_decisao where extracao_id=x), 'decisao');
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
select t.caso('AT18 curador NAO fabrica registro de decisao sem a decisao de verdade', '23514', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$
  insert into oe_elegibilidade_decisao (extracao_id, edital_id, decisao, motivo, proposta, decidido_por)
  select id, edital_id, 'rejeitar', 'Registro avulso, sem decisao', '{}', '00000000-0000-0000-0000-00000000c002' from t.prop where status='pendente' order by id limit 1 $q$);
select t.caso('AT19 ninguem altera o registro de decisao', '42501', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$ update oe_elegibilidade_decisao set motivo = 'outro' $q$);
select t.caso('AT20 ninguem apaga o registro de decisao', '42501', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$ delete from oe_elegibilidade_decisao $q$);
select t.caso('AT21 analise pendente nao e confirmada nem por gravacao direta na tabela', '23514', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$
  insert into oe_elegibilidade (edital_id, tipo_participante, papel, natureza, estado, status) values ('00000000-0000-0000-0000-0000000000e3','empresa','parceira','privada_com_fins_lucrativos','pendente_analise','confirmado') $q$);
select t.caso('AT22 gravacao direta de classificacao afirmativa sem evidencia e desfeita no COMMIT (validacao DEFERRED)', '23514', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$
  insert into oe_elegibilidade (edital_id, tipo_participante, papel, natureza, estado, forma, status) values ('00000000-0000-0000-0000-0000000000e3','empresa','parceira','privada_com_fins_lucrativos','permitido','direta','confirmado') $q$);
select t.caso('AT23 historico das decisoes mantidas: criacao com executor e aprovador humanos, lido so pela curadoria', 'ok', 'authenticated', '00000000-0000-0000-0000-00000000c002', $q$
  select t.exige((select count(*) = 2 and bool_and(executado_por = '00000000-0000-0000-0000-00000000c001' and aprovado_por = '00000000-0000-0000-0000-00000000c001'
                    and novo->>'status' = 'confirmado') from oe_elegibilidade_historico), 'historico');
  select t.exige((select count(*) = 2 and bool_and(decidido_por = '00000000-0000-0000-0000-00000000c001') from oe_elegibilidade_decisao), 'decisoes') $q$);

-- ================= 6. NADA DO QUE EXISTIA MUDOU DEPOIS DOS TESTES =================
select t.caso('PR7 depois de todos os testes, as 22 + 14 + 57 linhas originais seguem identicas', 'ok', 'postgres', null, $q$
  select t.exige(t.igual_antes(), 'impressao digital mudou') $q$);
commit;
