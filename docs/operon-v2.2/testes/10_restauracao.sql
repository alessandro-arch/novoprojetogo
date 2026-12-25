\set ON_ERROR_STOP on
-- dano SÓ no banco isolado: altera uma linha e apaga outra, depois restaura a cópia.
begin;
update oe_edital set objetivo='DANO SIMULADO' where id='00000000-0000-0000-0000-0000000000e1';
delete from oe_extracao where id=(select id from t.prop where id in(select id from t.ids_antes) order by id limit 1);
commit;
\ir ../restaurar_backup_pre_fase_a.sql
select t.exige(t.igual_antes(),'backup nao restaurou o conteudo original');
-- novas linhas de teste persistem: restauração não apaga dado criado depois da cópia.
select t.exige((select count(*)=3 from oe_proposta_decisao),'decisoes de teste sumiram');
