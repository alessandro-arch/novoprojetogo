-- Testes de comportamento da v2.2 (fases A, B e C aplicadas). Banco isolado.
\set ON_ERROR_STOP on
begin;
-- Helper só de TESTE: as confirmações das regressões também passam pelo fluxo obrigatório.
-- Cria uma proposta sintética a partir da classificação proposta e confirma pela RPC real.
create or replace function t.confirmar(_id uuid) returns void language plpgsql as $$
declare g public.oe_elegibilidade%rowtype; x uuid; n int;
begin
  select * into g from public.oe_elegibilidade where id=_id;
  select count(*) into n from public.oe_elegibilidade_evidencia where elegibilidade_id=_id;
  insert into public.oe_extracao(edital_id,campo,valor,confianca)
  values(g.edital_id,'elegibilidade_participante',to_jsonb(g)::text,'alta') returning id into x;
  perform public.oe_eleg_decidir(x,'aprovar',null,null,null,n);
end $$;
grant execute on function t.confirmar(uuid) to authenticated;

-- ---------- T1 · naturezas diferentes, mesmo edital e papel (IES: as três naturezas são válidas) ----------
select t.caso('T1 IES sem fins permitida e IES com fins proibida, mesmo edital e papel', 'ok', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$
  insert into oe_elegibilidade (id, edital_id, tipo_participante, papel, natureza, estado, forma, status) values
    ('00000000-0000-0000-0000-000000000101','00000000-0000-0000-0000-0000000000e1','ies','executora','privada_sem_fins_lucrativos','permitido','direta','proposto'),
    ('00000000-0000-0000-0000-000000000102','00000000-0000-0000-0000-0000000000e1','ies','executora','privada_com_fins_lucrativos','proibido','proibida','proposto');
  insert into oe_elegibilidade_evidencia (elegibilidade_id, documento_id, item, pagina, trecho) values
    ('00000000-0000-0000-0000-000000000101','00000000-0000-0000-0000-0000000000d1','3.1','4','IES publica ou privada sem fins lucrativos'),
    ('00000000-0000-0000-0000-000000000102','00000000-0000-0000-0000-0000000000d1','3.1','4','IES publica ou privada sem fins lucrativos');
$q$, true);
select t.caso('T1 as duas linhas de IES coexistem com estados diferentes', 'ok', 'postgres', null, $q$
  select t.exige((select count(distinct estado) from oe_elegibilidade where edital_id='00000000-0000-0000-0000-0000000000e1' and tipo_participante='ies' and papel='executora') = 2) $q$);
select t.caso('T1b chave unica rejeita duplicata', '23505', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$
  insert into oe_elegibilidade (edital_id, tipo_participante, papel, natureza, estado) values ('00000000-0000-0000-0000-0000000000e1','ies','executora','privada_sem_fins_lucrativos','nao_informado') $q$);

-- ---------- V2.2 · Lei 10.973/2004, art. 2º, V: ICT é pública ou privada sem fins lucrativos ----------
select t.caso('V1 ICT publica e ICT privada sem fins lucrativos sao aceitas', 'ok', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$
  insert into oe_elegibilidade (id, edital_id, tipo_participante, papel, natureza, estado, forma) values
    ('00000000-0000-0000-0000-000000000201','00000000-0000-0000-0000-0000000000e1','ict','executora','publica','permitido','direta'),
    ('00000000-0000-0000-0000-000000000202','00000000-0000-0000-0000-0000000000e1','ict','executora','privada_sem_fins_lucrativos','permitido','direta');
  insert into oe_elegibilidade_evidencia (elegibilidade_id, documento_id, item, trecho) values
    ('00000000-0000-0000-0000-000000000201','00000000-0000-0000-0000-0000000000d1','3.1','ICT publica ou privada sem fins lucrativos'),
    ('00000000-0000-0000-0000-000000000202','00000000-0000-0000-0000-0000000000d1','3.1','ICT publica ou privada sem fins lucrativos'); $q$);
select t.caso('V2 ICT privada com fins lucrativos e rejeitada pela curadoria', '23514', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$
  insert into oe_elegibilidade (edital_id, tipo_participante, papel, natureza, estado) values ('00000000-0000-0000-0000-0000000000e1','ict','executora','privada_com_fins_lucrativos','nao_informado') $q$);
select t.caso('V2 nem como vedacao do edital (proibido) a combinacao e aceita', '23514', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$
  insert into oe_elegibilidade (id, edital_id, tipo_participante, papel, natureza, estado, forma) values ('00000000-0000-0000-0000-000000000203','00000000-0000-0000-0000-0000000000e1','ict','executora','privada_com_fins_lucrativos','proibido','proibida');
  insert into oe_elegibilidade_evidencia (elegibilidade_id, documento_id, item, trecho) values ('00000000-0000-0000-0000-000000000203','00000000-0000-0000-0000-0000000000d1','3.1','ICT publica ou privada sem fins lucrativos'); $q$);
select t.caso('V2 ICT com fins lucrativos rejeitada para o agente (service_role)', '23514', 'service_role', null, $q$
  insert into oe_elegibilidade (edital_id, tipo_participante, papel, natureza, estado) values ('00000000-0000-0000-0000-0000000000e1','ict','parceira','privada_com_fins_lucrativos','pendente_analise') $q$);
select t.caso('V2 ICT com fins lucrativos rejeitada para o coletor', '23514', 'operon_coletor', null, $q$
  insert into oe_elegibilidade (edital_id, tipo_participante, papel, natureza, estado) values ('00000000-0000-0000-0000-0000000000e1','ict','parceira','privada_com_fins_lucrativos','pendente_analise') $q$);
select t.caso('V2 ICT com fins lucrativos rejeitada ate na manutencao (postgres)', '23514', 'postgres', null, $q$
  insert into oe_elegibilidade (edital_id, tipo_participante, papel, natureza, estado) values ('00000000-0000-0000-0000-0000000000e1','ict','parceira','privada_com_fins_lucrativos','pendente_analise') $q$);
select t.caso('V2 o check tambem barra, mesmo com o trigger desligado', '23514', 'postgres', null, $q$
  alter table oe_elegibilidade disable trigger oe_eleg_protege_curadoria_trg;
  insert into oe_elegibilidade (edital_id, tipo_participante, papel, natureza, estado) values ('00000000-0000-0000-0000-0000000000e1','ict','parceira','privada_com_fins_lucrativos','pendente_analise') $q$);
select t.caso('V2 a mensagem de erro cita a lei e orienta o que fazer', 'ok', 'postgres', null, $q$
  do $d$ declare m text; h text; begin
    begin
      insert into oe_elegibilidade (edital_id, tipo_participante, papel, natureza, estado) values ('00000000-0000-0000-0000-0000000000e1','ict','parceira','privada_com_fins_lucrativos','pendente_analise');
    exception when check_violation then get stacked diagnostics m = message_text, h = pg_exception_hint; end;
    perform t.exige(m like '%ICT nao pode ser privada com fins lucrativos%' and m like '%10.973/2004%' and h like '%empresa%' and h like '%revisao humana%', coalesce(m,'sem erro'));
  end $d$ $q$);
select t.caso('V3 nomenclatura ambigua: ICT de natureza desconhecida entra como proposta, com o trecho original', 'ok', 'operon_coletor', null, $q$
  insert into oe_elegibilidade (id, edital_id, tipo_participante, papel, natureza, estado, forma, condicao) values ('00000000-0000-0000-0000-000000000204','00000000-0000-0000-0000-0000000000e1','ict','parceira','nao_informado','condicionado','condicionada','Consorcio internacional');
  insert into oe_elegibilidade_evidencia (elegibilidade_id, documento_id, item, trecho) values ('00000000-0000-0000-0000-000000000204','00000000-0000-0000-0000-0000000000d1','4.2','Research and technology organisations, including private RTOs, are eligible.');
  select t.exige((select count(*) from oe_elegibilidade_evidencia where elegibilidade_id='00000000-0000-0000-0000-000000000204' and trecho like 'Research and technology%') = 1) $q$, true);
select t.caso('V3 ICT de natureza desconhecida NAO pode ser confirmada', '23514', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$
  select t.confirmar('00000000-0000-0000-0000-000000000204') $q$);
select t.caso('V3 a pendencia de publicacao nomeia a ICT de natureza desconhecida', 'ok', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$
  select t.exige(array_to_string(oe_pendencias_publicacao('00000000-0000-0000-0000-0000000000e1'), ' ') like '%ICT com natureza desconhecida%') $q$);
select t.caso('V3 a evidencia original da proposta ambigua nao pode ser apagada', '42501', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$
  delete from oe_elegibilidade_evidencia where elegibilidade_id='00000000-0000-0000-0000-000000000204' $q$);
select t.caso('V4 empresa privada com fins lucrativos e o padrao e pode ser confirmada', 'ok', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$
  insert into oe_elegibilidade (id, edital_id, tipo_participante, papel, natureza, estado, forma) values ('00000000-0000-0000-0000-000000000205','00000000-0000-0000-0000-0000000000e1','empresa','proponente','privada_com_fins_lucrativos','permitido','direta');
  insert into oe_elegibilidade_evidencia (elegibilidade_id, documento_id, item, trecho) values ('00000000-0000-0000-0000-000000000205','00000000-0000-0000-0000-0000000000d1','2.1','Sao elegiveis empresas brasileiras');
  select t.confirmar('00000000-0000-0000-0000-000000000205') $q$, true);
select t.caso('V4 chamada empresarial NAO concede elegibilidade a IES: nenhuma linha de IES proponente nasce', 'ok', 'postgres', null, $q$
  select t.exige((select count(*) from oe_elegibilidade where edital_id='00000000-0000-0000-0000-0000000000e1' and tipo_participante='ies' and papel='proponente' and estado in ('permitido','condicionado')) = 0);
  select t.exige((select count(*) from oe_elegibilidade where edital_id='00000000-0000-0000-0000-0000000000e1' and tipo_participante='empresa' and papel='proponente' and status='confirmado') = 1) $q$);
select t.caso('V4 empresa com natureza fora do padrao NAO e confirmada sem evidencia expressa', '23514', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$
  insert into oe_elegibilidade (id, edital_id, tipo_participante, papel, natureza, estado) values ('00000000-0000-0000-0000-000000000206','00000000-0000-0000-0000-0000000000e1','empresa','coexecutora','publica','nao_informado');
  select t.confirmar('00000000-0000-0000-0000-000000000206') $q$);
select t.caso('V4 empresa publica e confirmada quando o documento a define expressamente', 'ok', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$
  insert into oe_elegibilidade (id, edital_id, tipo_participante, papel, natureza, estado, forma) values ('00000000-0000-0000-0000-000000000206','00000000-0000-0000-0000-0000000000e1','empresa','coexecutora','publica','permitido','direta');
  insert into oe_elegibilidade_evidencia (elegibilidade_id, documento_id, item, trecho) values ('00000000-0000-0000-0000-000000000206','00000000-0000-0000-0000-0000000000d1','2.2','Empresas publicas e sociedades de economia mista podem ser coexecutoras');
  select t.confirmar('00000000-0000-0000-0000-000000000206') $q$);
select t.caso('V5 tipo, natureza e papel sao independentes: a mesma IES com fins lucrativos tem respostas diferentes por papel', 'ok', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$
  insert into oe_elegibilidade (id, edital_id, tipo_participante, papel, natureza, estado, forma, condicao) values ('00000000-0000-0000-0000-000000000207','00000000-0000-0000-0000-0000000000e1','ies','parceira','privada_com_fins_lucrativos','condicionado','condicionada','Sem repasse de recursos');
  insert into oe_elegibilidade_evidencia (elegibilidade_id, documento_id, item, trecho) values ('00000000-0000-0000-0000-000000000207','00000000-0000-0000-0000-0000000000d1','3.4','Instituicoes com fins lucrativos podem ser parceiras, sem repasse');
  select t.exige((select count(distinct estado) from oe_elegibilidade where edital_id='00000000-0000-0000-0000-0000000000e1' and tipo_participante='ies' and natureza='privada_com_fins_lucrativos' and papel in ('executora','parceira')) = 2) $q$);
-- ---------- V2.2 · incompatibilidade jurídica × vedação declarada (contrato 3.1.2, T1-incomp) ----------
select t.caso('I1 edital que so admite ICT: IES com fins lucrativos fica incompativel_juridicamente, nao proibido', 'ok', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$
  insert into oe_elegibilidade (id, edital_id, tipo_participante, papel, natureza, estado) values ('00000000-0000-0000-0000-000000000301','00000000-0000-0000-0000-0000000000e3','ies','executora','privada_com_fins_lucrativos','incompativel_juridicamente');
  insert into oe_elegibilidade_evidencia (elegibilidade_id, url, item, trecho) values ('00000000-0000-0000-0000-000000000301','https://exemplo.test/cnpq27.pdf','3.1','Poderao ser executoras as ICT');
  select t.exige((select estado from oe_elegibilidade where id='00000000-0000-0000-0000-000000000301') = 'incompativel_juridicamente');
  select t.exige((select estado from oe_elegibilidade where id='00000000-0000-0000-0000-000000000102') = 'proibido');
  select t.exige((select count(distinct estado) from oe_elegibilidade where id in ('00000000-0000-0000-0000-000000000301','00000000-0000-0000-0000-000000000102')) = 2, 'vedacao declarada e incompatibilidade receberam o mesmo estado') $q$);
select t.caso('I2 incompatibilidade juridica sem o trecho que exige a categoria e bloqueada', '23514', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$
  insert into oe_elegibilidade (edital_id, tipo_participante, papel, natureza, estado) values ('00000000-0000-0000-0000-0000000000e3','ies','executora','privada_com_fins_lucrativos','incompativel_juridicamente') $q$);
select t.caso('I3 incompatibilidade juridica com forma proibida e bloqueada (proibida e so vedacao declarada)', '23514', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$
  insert into oe_elegibilidade (edital_id, tipo_participante, papel, natureza, estado, forma) values ('00000000-0000-0000-0000-0000000000e3','ies','executora','privada_com_fins_lucrativos','incompativel_juridicamente','proibida') $q$);
select t.caso('I3 incompatibilidade juridica com forma direta e bloqueada', '23514', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$
  insert into oe_elegibilidade (edital_id, tipo_participante, papel, natureza, estado, forma) values ('00000000-0000-0000-0000-0000000000e3','ies','executora','privada_com_fins_lucrativos','incompativel_juridicamente','direta') $q$);
select t.caso('I4 ICT com fins lucrativos continua rejeitada, tambem como incompativel_juridicamente', '23514', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$
  insert into oe_elegibilidade (edital_id, tipo_participante, papel, natureza, estado) values ('00000000-0000-0000-0000-0000000000e3','ict','executora','privada_com_fins_lucrativos','incompativel_juridicamente') $q$);
select t.caso('I5 o coletor propoe incompatibilidade juridica com evidencia, sem confirmar', 'ok', 'operon_coletor', null, $q$
  insert into oe_elegibilidade (id, edital_id, tipo_participante, papel, natureza, estado) values ('00000000-0000-0000-0000-000000000302','00000000-0000-0000-0000-0000000000e3','ies','executora','privada_com_fins_lucrativos','incompativel_juridicamente');
  insert into oe_elegibilidade_evidencia (elegibilidade_id, url, item, trecho) values ('00000000-0000-0000-0000-000000000302','https://exemplo.test/cnpq27.pdf','3.1','Poderao ser executoras as ICT');
  select t.exige((select status = 'proposto' from oe_elegibilidade where id='00000000-0000-0000-0000-000000000302')) $q$);
select t.caso('I6 incompatibilidade juridica confirmada pela curadoria nao bloqueia a publicacao', 'ok', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$
  insert into oe_elegibilidade (id, edital_id, tipo_participante, papel, natureza, estado) values ('00000000-0000-0000-0000-000000000303','00000000-0000-0000-0000-0000000000e3','ies','executora','privada_com_fins_lucrativos','incompativel_juridicamente');
  insert into oe_elegibilidade_evidencia (elegibilidade_id, url, item, trecho) values ('00000000-0000-0000-0000-000000000303','https://exemplo.test/cnpq27.pdf','3.1','Poderao ser executoras as ICT');
  select t.confirmar('00000000-0000-0000-0000-000000000303');
  update oe_edital set restricao_ies='outra', status_curadoria='publicado' where id='00000000-0000-0000-0000-0000000000e3';
  select t.exige((select status_curadoria from oe_edital where id='00000000-0000-0000-0000-0000000000e3') = 'publicado') $q$);
select t.caso('I7 incompatibilidade juridica NAO entra no campo publicado restricao_ies (vocabulario do contrato 3.5)', '23514', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$
  update oe_edital set restricao_ies='incompativel_juridicamente' where id='00000000-0000-0000-0000-0000000000e3' $q$);
select t.caso('Estado afirmativo sem evidencia e bloqueado', '23514', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$
  insert into oe_elegibilidade (edital_id, tipo_participante, papel, natureza, estado) values ('00000000-0000-0000-0000-0000000000e1','empresa','executora','privada_com_fins_lucrativos','permitido') $q$);

-- ---------- T2 · conflito documental ----------
select t.caso('T2 conflito com 1 evidencia divergente e bloqueado', '23514', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$
  insert into oe_elegibilidade (id, edital_id, tipo_participante, papel, natureza, estado) values ('00000000-0000-0000-0000-000000000103','00000000-0000-0000-0000-0000000000e1','ies','proponente','privada_com_fins_lucrativos','conflito_documental');
  insert into oe_elegibilidade_evidencia (elegibilidade_id, documento_id, item, trecho, divergente) values ('00000000-0000-0000-0000-000000000103','00000000-0000-0000-0000-0000000000d1','6.4','IES publica ou privada', true); $q$);
select t.caso('T2 conflito com a MESMA evidencia repetida e bloqueado', '23514', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$
  insert into oe_elegibilidade (id, edital_id, tipo_participante, papel, natureza, estado) values ('00000000-0000-0000-0000-000000000103','00000000-0000-0000-0000-0000000000e1','ies','proponente','privada_com_fins_lucrativos','conflito_documental');
  insert into oe_elegibilidade_evidencia (elegibilidade_id, documento_id, item, trecho, divergente) values
    ('00000000-0000-0000-0000-000000000103','00000000-0000-0000-0000-0000000000d1','6.4','IES publica ou privada', true), ('00000000-0000-0000-0000-000000000103','00000000-0000-0000-0000-0000000000d1','6.4','IES publica ou privada', true); $q$);
select t.caso('T2 conflito com 2 evidencias divergentes de origens distintas e aceito', 'ok', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$
  insert into oe_elegibilidade (id, edital_id, tipo_participante, papel, natureza, estado, forma, condicao) values
    ('00000000-0000-0000-0000-000000000103','00000000-0000-0000-0000-0000000000e1','ies','proponente','privada_com_fins_lucrativos','conflito_documental','condicionada','Vinculo com IES no ES');
  insert into oe_elegibilidade_evidencia (elegibilidade_id, documento_id, item, trecho, divergente) values
    ('00000000-0000-0000-0000-000000000103','00000000-0000-0000-0000-0000000000d1','6.4','IES publica ou privada', true),
    ('00000000-0000-0000-0000-000000000103','00000000-0000-0000-0000-0000000000d2','Clausula Quarta, XVII','publica ou privada sem fins lucrativos', true); $q$, true);

-- ---------- consistência de estado, forma, condição e evidência ----------
select t.caso('proibido com forma condicionada e bloqueado', '23514', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$
  insert into oe_elegibilidade (edital_id, tipo_participante, papel, natureza, estado, forma, condicao) values ('00000000-0000-0000-0000-0000000000e1','empresa','parceira','publica','proibido','condicionada','x') $q$);
select t.caso('permitido com forma proibida e bloqueado', '23514', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$
  insert into oe_elegibilidade (edital_id, tipo_participante, papel, natureza, estado, forma) values ('00000000-0000-0000-0000-0000000000e1','empresa','parceira','publica','permitido','proibida') $q$);
select t.caso('condicionado sem condicao e bloqueado', '23514', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$
  insert into oe_elegibilidade (edital_id, tipo_participante, papel, natureza, estado) values ('00000000-0000-0000-0000-0000000000e1','empresa','parceira','publica','condicionado') $q$);
select t.caso('nao_informado com forma afirmativa e bloqueado', '23514', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$
  insert into oe_elegibilidade (edital_id, tipo_participante, papel, natureza, estado, forma) values ('00000000-0000-0000-0000-0000000000e1','empresa','parceira','publica','nao_informado','direta') $q$);
select t.caso('evidencia sem documento e sem URL e bloqueada', '23514', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$
  insert into oe_elegibilidade_evidencia (elegibilidade_id, trecho) values ('00000000-0000-0000-0000-000000000101','texto') $q$);
select t.caso('evidencia sem trecho e bloqueada', '23514', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$
  insert into oe_elegibilidade_evidencia (elegibilidade_id, documento_id, trecho) values ('00000000-0000-0000-0000-000000000101','00000000-0000-0000-0000-0000000000d1','  ') $q$);
select t.caso('evidencia com documento de OUTRO edital e bloqueada', '23514', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$
  insert into oe_elegibilidade_evidencia (elegibilidade_id, documento_id, trecho) values ('00000000-0000-0000-0000-000000000101','00000000-0000-0000-0000-0000000000d3','texto') $q$);
select t.caso('trecho integral com mais de 200 caracteres e aceito', 'ok', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$
  insert into oe_elegibilidade_evidencia (elegibilidade_id, documento_id, trecho) values ('00000000-0000-0000-0000-000000000101','00000000-0000-0000-0000-0000000000d1', repeat('texto oficial integral ', 40)) $q$);

-- ---------- T3 · rodadas e etapas ----------
select t.caso('T3 etapa vinculada a rodada do mesmo edital', 'ok', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$
  insert into oe_rodada (id, edital_id, ordem, etapa, rodada_id, data_oficial, prazo_estado) values ('00000000-0000-0000-0000-000000000051','00000000-0000-0000-0000-0000000000e1',2,'resultado_final','00000000-0000-0000-0000-0000000000a1','2027-04-10','desconhecido') $q$, true);
select t.caso('T3 etapa apontando rodada de OUTRO edital e bloqueada', '23503', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$
  insert into oe_rodada (edital_id, ordem, etapa, rodada_id) values ('00000000-0000-0000-0000-0000000000e1',3,'recurso','00000000-0000-0000-0000-0000000000a2') $q$);
select t.caso('T3 etapa apontando para outra etapa e bloqueada', '23514', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$
  insert into oe_rodada (edital_id, ordem, etapa, rodada_id) values ('00000000-0000-0000-0000-0000000000e1',3,'recurso','00000000-0000-0000-0000-000000000051') $q$);
select t.caso('T3 etapa sem tipo e bloqueada', '23514', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$
  insert into oe_rodada (edital_id, ordem, rodada_id) values ('00000000-0000-0000-0000-0000000000e1',3,'00000000-0000-0000-0000-0000000000a1') $q$);
select t.caso('T3 rodada com etapas nao pode virar etapa', '23514', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$
  insert into oe_rodada (id, edital_id, ordem) values ('00000000-0000-0000-0000-0000000000a9','00000000-0000-0000-0000-0000000000e1',9);
  update oe_rodada set rodada_id='00000000-0000-0000-0000-0000000000a9', etapa='submissao' where id='00000000-0000-0000-0000-0000000000a1' $q$);
select t.caso('T3b data oficial separada do instante convertido', 'ok', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$
  update oe_rodada set data_oficial='2027-02-15', hora_declarada='23h59', fuso_original='horario de Brasilia', prazo_estado='confirmado' where id='00000000-0000-0000-0000-0000000000a1';
  select t.exige((select data_oficial <> (prazo_fim at time zone 'UTC')::date from oe_rodada where id='00000000-0000-0000-0000-0000000000a1')) $q$);
-- ---------- T4 · hora nunca presumida ----------
select t.caso('T4 prazo desconhecido com hora preenchida e bloqueado', '23514', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$
  update oe_rodada set prazo_estado='desconhecido', hora_declarada='23h59' where id='00000000-0000-0000-0000-0000000000a1' $q$);
select t.caso('T4 prazo confirmado sem hora declarada e bloqueado', '23514', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$
  update oe_rodada set prazo_estado='confirmado', hora_declarada=null where id='00000000-0000-0000-0000-0000000000a1' $q$);
select t.caso('T4 prazo sem hora fica como desconhecido', 'ok', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$
  update oe_rodada set prazo_estado='desconhecido', data_oficial='2027-02-15' where id='00000000-0000-0000-0000-0000000000a1' $q$);
select t.caso('T4 conflito de fuso guarda hora declarada e fuso de origem', 'ok', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$
  update oe_rodada set prazo_estado='conflito_de_fuso', hora_declarada='15h', fuso_original='CEST' where id='00000000-0000-0000-0000-0000000000a1' $q$);
select t.caso('valor de rodada negativo e bloqueado', '23514', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$
  update oe_rodada set valor_reais=-1 where id='00000000-0000-0000-0000-0000000000a1' $q$);

-- ---------- Segurança · usuário comum ----------
select t.caso('S1 usuario comum NAO cria classificacao', '42501', 'authenticated', '00000000-0000-0000-0000-00000000a001', $q$
  insert into oe_elegibilidade (edital_id, tipo_participante, papel, natureza, estado) values ('00000000-0000-0000-0000-0000000000e2','ies','proponente','publica','nao_informado') $q$);
select t.caso('S2 usuario comum NAO altera nem confirma classificacao', 'ok', 'authenticated', '00000000-0000-0000-0000-00000000a001', $q$
  update oe_elegibilidade set estado='permitido' where id='00000000-0000-0000-0000-000000000102';
  select t.exige((select count(*) from oe_elegibilidade) = 0, 'usuario comum enxergou classificacao de edital nao publicado') $q$);
select t.caso('S2 a linha continua proibida depois da tentativa', 'ok', 'postgres', null, $q$
  select t.exige((select estado from oe_elegibilidade where id='00000000-0000-0000-0000-000000000102') = 'proibido') $q$);
select t.caso('S3 usuario comum NAO cria evidencia', '42501', 'authenticated', '00000000-0000-0000-0000-00000000a001', $q$
  insert into oe_elegibilidade_evidencia (elegibilidade_id, documento_id, trecho) values ('00000000-0000-0000-0000-000000000101','00000000-0000-0000-0000-0000000000d1','x') $q$);
select t.caso('S4 visitante sem login nao tem acesso algum', '42501', 'anon', null, $q$ select count(*) from oe_elegibilidade $q$);
select t.caso('S5 ninguem autenticado apaga classificacao', '42501', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$ delete from oe_elegibilidade where id='00000000-0000-0000-0000-000000000101' $q$);
select t.caso('S6 ninguem autenticado escreve no historico', '42501', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$
  insert into oe_elegibilidade_historico (elegibilidade_id, edital_id, operacao, novo, executado_papel) values ('00000000-0000-0000-0000-000000000101','00000000-0000-0000-0000-0000000000e1','criacao','{}','x') $q$);

-- ---------- Segurança · curadoria humana ----------
select t.caso('S7 curadora confirma e o banco carimba o PROPRIO usuario', 'ok', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$
  select t.confirmar('00000000-0000-0000-0000-000000000101');
  select t.confirmar('00000000-0000-0000-0000-000000000102');
  select t.exige((select bool_and(confirmado_por = '00000000-0000-0000-0000-00000000c001' and confirmado_em > now() - interval '1 minute') from oe_elegibilidade where id in ('00000000-0000-0000-0000-000000000101','00000000-0000-0000-0000-000000000102'))) $q$, true);
select t.caso('S8 identidade da classificacao nao muda', '23514', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$
  update oe_elegibilidade set natureza='publica' where id='00000000-0000-0000-0000-000000000101' $q$);
select t.caso('S9 historico guarda criacao e confirmacao, com executor e aprovador', 'ok', 'postgres', null, $q$
  select t.exige((select count(*) from oe_elegibilidade_historico where elegibilidade_id='00000000-0000-0000-0000-000000000101') = 2);
  select t.exige((select aprovado_por = '00000000-0000-0000-0000-00000000c001' and executado_por = '00000000-0000-0000-0000-00000000c001' and executado_papel = 'authenticated' and anterior->>'status' = 'proposto'
                    from oe_elegibilidade_historico where elegibilidade_id='00000000-0000-0000-0000-000000000101' and operacao='alteracao')) $q$);
select t.caso('S10 usuario comum ve so o confirmado de edital PUBLICADO', 'ok', 'postgres', null, $q$
  insert into oe_elegibilidade (id, edital_id, tipo_participante, papel, natureza, estado) values
    ('00000000-0000-0000-0000-000000000105','00000000-0000-0000-0000-0000000000e2','ies','proponente','publica','nao_informado'), ('00000000-0000-0000-0000-000000000106','00000000-0000-0000-0000-0000000000e2','ies','proponente','nao_informado','pendente_analise') $q$, true);
select t.caso('S10 (confirmacao da linha publica pela curadora)', 'ok', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$
  select t.confirmar('00000000-0000-0000-0000-000000000105') $q$, true);
select t.caso('S10 leitura do usuario comum', 'ok', 'authenticated', '00000000-0000-0000-0000-00000000a001', $q$
  select t.exige((select array_agg(id::text) from oe_elegibilidade) = array['00000000-0000-0000-0000-000000000105'], 'leitura publica fora do esperado') $q$);

-- ---------- Teste 6 · o agente não sobrescreve a curadoria (chave atual: service_role) ----------
select t.caso('A1 service_role NAO confirma classificacao, mesmo informando um humano', '42501', 'service_role', null, $q$
  insert into oe_elegibilidade (edital_id, tipo_participante, papel, natureza, estado, status, confirmado_por, confirmado_em)
  values ('00000000-0000-0000-0000-0000000000e1','pesquisador','proponente','nao_aplicavel','nao_informado','confirmado','00000000-0000-0000-0000-00000000c001',now()) $q$);
select t.caso('A2 service_role NAO altera classificacao confirmada', '42501', 'service_role', null, $q$
  update oe_elegibilidade set estado='permitido', forma='direta' where id='00000000-0000-0000-0000-000000000102' $q$);
select t.caso('A3 service_role NAO apaga evidencia', '42501', 'service_role', null, $q$ delete from oe_elegibilidade_evidencia $q$);
select t.caso('A4 service_role NAO apaga classificacao', '42501', 'service_role', null, $q$ delete from oe_elegibilidade $q$);
select t.caso('A5 service_role propoe classificacao e junta evidencia', 'ok', 'service_role', null, $q$
  insert into oe_elegibilidade (id, edital_id, tipo_participante, papel, natureza, estado, condicao, forma) values ('00000000-0000-0000-0000-000000000107','00000000-0000-0000-0000-0000000000e1','empresa','parceira','privada_com_fins_lucrativos','condicionado','Somente em parceria com ICT','condicionada');
  insert into oe_elegibilidade_evidencia (elegibilidade_id, documento_id, item, trecho) values ('00000000-0000-0000-0000-000000000107','00000000-0000-0000-0000-0000000000d1','4.2','empresas somente em parceria');
  select t.exige((select status = 'proposto' and confirmado_por is null from oe_elegibilidade where id='00000000-0000-0000-0000-000000000107')) $q$);
select t.caso('A6 edital com evidencia vinculada nao e excluido', 'erro', 'postgres', null, $q$ delete from oe_edital where id='00000000-0000-0000-0000-0000000000e1' $q$);

-- ---------- Teste 6 · papel de menor privilégio do coletor (FASE C) ----------
select t.caso('C1 coletor atualiza campo factual (titulo)', 'ok', 'operon_coletor', null, $q$
  update oe_edital set titulo='Titulo novo' where id='00000000-0000-0000-0000-0000000000e1';
  select t.exige((select titulo from oe_edital where id='00000000-0000-0000-0000-0000000000e1') = 'Titulo novo', 'RLS impediu a escrita factual') $q$);
select t.caso('C2 coletor NAO escreve status_curadoria', '42501', 'operon_coletor', null, $q$ update oe_edital set status_curadoria='publicado' where id='00000000-0000-0000-0000-0000000000e1' $q$);
select t.caso('C3 coletor NAO escreve objetivo', '42501', 'operon_coletor', null, $q$ update oe_edital set objetivo='x' where id='00000000-0000-0000-0000-0000000000e1' $q$);
select t.caso('C4 coletor NAO escreve restricao_ies', '42501', 'operon_coletor', null, $q$ update oe_edital set restricao_ies='sem_restricao' where id='00000000-0000-0000-0000-0000000000e1' $q$);
select t.caso('C5 coletor NAO apaga edital', '42501', 'operon_coletor', null, $q$ delete from oe_edital where id='00000000-0000-0000-0000-0000000000e1' $q$);
select t.caso('C6 coletor cria ficha como rascunho', 'ok', 'operon_coletor', null, $q$
  insert into oe_edital (fonte_id, numero, ano, titulo, chave_externa, url_oficial) values ('00000000-0000-0000-0000-0000000000f1','99',2026,'Novo','e99','https://exemplo.test/e99') $q$);
select t.caso('C7 coletor NAO cria ficha ja publicada', '42501', 'operon_coletor', null, $q$
  insert into oe_edital (fonte_id, numero, ano, titulo, chave_externa, url_oficial, status_curadoria) values ('00000000-0000-0000-0000-0000000000f1','98',2026,'Novo','e98','https://exemplo.test/e98','publicado') $q$);
select t.caso('C8 coletor NAO cria ficha com campo de curadoria preenchido', '42501', 'operon_coletor', null, $q$
  insert into oe_edital (fonte_id, numero, ano, titulo, chave_externa, url_oficial, objetivo) values ('00000000-0000-0000-0000-0000000000f1','97',2026,'Novo','e97','https://exemplo.test/e97','texto') $q$);
select t.caso('C9 coletor registra proposta pendente em oe_extracao', 'ok', 'operon_coletor', null, $q$
  insert into oe_extracao (edital_id, campo, valor, trecho_origem, documento_id, confianca) values ('00000000-0000-0000-0000-0000000000e1','hora_limite_sugerida','23h59','ate 23h59 (horario de Brasilia)','00000000-0000-0000-0000-0000000000d1','alta') $q$);
select t.caso('C10 coletor NAO cria proposta ja aprovada', '42501', 'operon_coletor', null, $q$
  insert into oe_extracao (edital_id, campo, valor, confianca, status) values ('00000000-0000-0000-0000-0000000000e1','restricao_ies_sugerida','sem_restricao','alta','aprovado') $q$);
select t.caso('C11 coletor NAO aprova a propria proposta', '42501', 'operon_coletor', null, $q$ update oe_extracao set status='aprovado' where id='00000000-0000-0000-0000-0000000000b1' $q$);
select t.caso('C12 coletor propoe classificacao com evidencia', 'ok', 'operon_coletor', null, $q$
  insert into oe_elegibilidade (id, edital_id, tipo_participante, papel, natureza, estado) values ('00000000-0000-0000-0000-000000000108','00000000-0000-0000-0000-0000000000e1','orgao_publico','parceira','publica','permitido');
  insert into oe_elegibilidade_evidencia (elegibilidade_id, documento_id, trecho) values ('00000000-0000-0000-0000-000000000108','00000000-0000-0000-0000-0000000000d1','orgaos publicos podem ser parceiros') $q$);
select t.caso('C13 coletor NAO confirma classificacao', '42501', 'operon_coletor', null, $q$ select t.confirmar('00000000-0000-0000-0000-000000000103') $q$);
select t.caso('C14 coletor NAO altera classificacao confirmada', 'ok', 'operon_coletor', null, $q$
  update oe_elegibilidade set estado='permitido', forma='direta' where id='00000000-0000-0000-0000-000000000102';
  select t.exige((select estado from oe_elegibilidade where id='00000000-0000-0000-0000-000000000102') = 'proibido', 'coletor alterou linha confirmada') $q$);
select t.caso('C15 coletor NAO troca valor ja confirmado', '42501', 'operon_coletor', null, $q$ update oe_edital set valor_total_reais=9 where id='00000000-0000-0000-0000-0000000000e2' $q$);
select t.caso('C16 coletor atualiza valor ainda nao confirmado', 'ok', 'operon_coletor', null, $q$ update oe_edital set valor_total_reais=700 where id='00000000-0000-0000-0000-0000000000e3' $q$);
select t.caso('C17 coletor NAO le tabelas fora do Operon (profiles)', '42501', 'operon_coletor', null, $q$ select count(*) from profiles $q$);
select t.caso('C18 coletor atualiza o estado da fonte', 'ok', 'operon_coletor', null, $q$ update oe_fonte set ultima_coleta_em=now(), falhas_seguidas=0 where id='00000000-0000-0000-0000-0000000000f1' $q$);
select t.caso('C19 coletor NAO renomeia a fonte', '42501', 'operon_coletor', null, $q$ update oe_fonte set nome='x' where id='00000000-0000-0000-0000-0000000000f1' $q$);
select t.caso('C20 coletor grava rodada e documento', 'ok', 'operon_coletor', null, $q$
  insert into oe_rodada (edital_id, ordem, prazo_fim) values ('00000000-0000-0000-0000-0000000000e3',1,now());
  insert into oe_documento (edital_id, tipo, rotulo, url) values ('00000000-0000-0000-0000-0000000000e3','edital','Edital','https://exemplo.test/e3.pdf') $q$);

-- ---------- Bloqueio de publicação no banco (FASE B) ----------
select t.caso('C21 futura fase C: coletor NAO junta evidencia a matriz confirmada (trigger da fase A vale para o papel futuro)', '42501', 'operon_coletor', null, $q$
  insert into oe_elegibilidade_evidencia(elegibilidade_id,url,trecho) values('00000000-0000-0000-0000-000000000102','https://exemplo.test/tardia.pdf','evidencia sem revisao humana') $q$);
select t.caso('LACUNA-C-DOC futura fase C ainda permite alterar metadados de documento oficial ja referenciado pela matriz confirmada; exige versionamento imutavel no coletor', 'ok', 'operon_coletor', null, $q$
  update oe_documento set url='https://exemplo.test/documento-mudado.pdf',hash_sha256=repeat('a',64) where id='00000000-0000-0000-0000-0000000000d1';
  select t.exige((select url='https://exemplo.test/documento-mudado.pdf' from oe_documento where id='00000000-0000-0000-0000-0000000000d1'));
  select t.exige((select count(*) from oe_elegibilidade_evidencia where elegibilidade_id='00000000-0000-0000-0000-000000000102' and documento_id='00000000-0000-0000-0000-0000000000d1')=1) $q$);

select t.caso('C22 futura fase C: coletor NAO executa as duas funcoes de decisao', 'ok', 'postgres', null, $q$
  select t.exige(not has_function_privilege('operon_coletor','public.oe_eleg_decidir(uuid,text,jsonb,jsonb,text,int)','execute')
    and not has_function_privilege('operon_coletor','public.oe_contrapartida_decidir(uuid,text,jsonb,text,boolean)','execute')) $q$);

select t.caso('P1 publicar com conflito documental aberto e bloqueado', '23514', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$ update oe_edital set status_curadoria='publicado' where id='00000000-0000-0000-0000-0000000000e1' $q$);
select t.caso('P1 a mensagem lista o conflito e a classificacao nao revisada', 'ok', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$
  select t.exige(array_to_string(oe_pendencias_publicacao('00000000-0000-0000-0000-0000000000e1'), ' ') like '%conflito documental%'
             and array_to_string(oe_pendencias_publicacao('00000000-0000-0000-0000-0000000000e1'), ' ') like '%nao revisada%') $q$);
select t.caso('P2 publicar com restricao_ies = pendente_conflito e bloqueado', '23514', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$
  update oe_edital set restricao_ies='pendente_conflito', status_curadoria='publicado' where id='00000000-0000-0000-0000-0000000000e3' $q$);
select t.caso('P3 publicar com proposta de restricao pendente e bloqueado', '23514', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$ update oe_edital set status_curadoria='publicado', restricao_ies='outra' where id='00000000-0000-0000-0000-0000000000e4' $q$);
select t.caso('P4 publicar com restricao_ies vazio quando o documento trata do tema e bloqueado', '23514', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$
  update oe_extracao set status='descartado' where id='00000000-0000-0000-0000-0000000000b1';
  update oe_edital set status_curadoria='publicado' where id='00000000-0000-0000-0000-0000000000e4' $q$);
select t.caso('P5 o bloqueio vale tambem para o agente (service_role)', '23514', 'service_role', null, $q$ update oe_edital set status_curadoria='publicado' where id='00000000-0000-0000-0000-0000000000e1' $q$);
select t.caso('P6 edital sem pendencias e publicado', 'ok', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$ update oe_edital set status_curadoria='publicado' where id='00000000-0000-0000-0000-0000000000e3' $q$);
select t.caso('P7 ficha JA publicada com pendencia continua publicada e editavel', 'ok', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$
  update oe_edital set objetivo='Texto revisado' where id='00000000-0000-0000-0000-0000000000e2';
  select t.exige((select status_curadoria from oe_edital where id='00000000-0000-0000-0000-0000000000e2') = 'publicado');
  select t.exige(cardinality(oe_pendencias_publicacao('00000000-0000-0000-0000-0000000000e2')) > 0, 'pendencia da ficha publicada nao foi sinalizada') $q$);

-- ---------- T7 · compatibilidade com o que já existia ----------
select t.caso('T7 objetivo curado, status e restricao originais preservados', 'ok', 'postgres', null, $q$
  select t.exige((select objetivo='Objetivo curado' and status_curadoria='rascunho' and restricao_ies='somente_publicas' from oe_edital where id='00000000-0000-0000-0000-0000000000e1')) $q$);
select t.caso('T7 rodadas e seguidores pre-existentes preservados', 'ok', 'postgres', null, $q$
  select t.exige((select count(*) from oe_rodada where id in ('00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000000a2') and rodada_id is null and etapa is null) = 2);
  select t.exige((select count(*) from oe_seguidor_edital) = 1) $q$);
select t.caso('T7b pendente_conflito aceito', 'ok', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$ update oe_edital set restricao_ies='pendente_conflito' where id='00000000-0000-0000-0000-0000000000e1' $q$);
select t.caso('T7b somente_publicas continua aceito', 'ok', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$ update oe_edital set restricao_ies='somente_publicas' where id='00000000-0000-0000-0000-0000000000e3' $q$);
select t.caso('T7b valor invalido continua rejeitado', '23514', 'authenticated', '00000000-0000-0000-0000-00000000c001', $q$ update oe_edital set restricao_ies='qualquer_coisa' where id='00000000-0000-0000-0000-0000000000e1' $q$);
select t.caso('T9 seguir duas vezes o mesmo edital nao duplica', '23505', 'authenticated', '00000000-0000-0000-0000-00000000a001', $q$
  insert into oe_seguidor_edital (user_id, edital_id) values ('00000000-0000-0000-0000-00000000a001','00000000-0000-0000-0000-0000000000e2') $q$);
select t.caso('T9 deixar de seguir e seguir de novo', 'ok', 'authenticated', '00000000-0000-0000-0000-00000000a001', $q$
  delete from oe_seguidor_edital where edital_id='00000000-0000-0000-0000-0000000000e2';
  insert into oe_seguidor_edital (user_id, edital_id) values ('00000000-0000-0000-0000-00000000a001','00000000-0000-0000-0000-0000000000e2');
  select t.exige((select count(*) from oe_seguidor_edital where edital_id='00000000-0000-0000-0000-0000000000e2') = 1) $q$);

commit;
