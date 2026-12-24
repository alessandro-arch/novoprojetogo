-- ============================================================================
-- Operon · fase A · CÓPIA DE SEGURANÇA PRÉVIA (opcional, recomendada)
--
-- Rodar no SQL Editor ANTES da fase A, apenas com aprovação de Alessandro.
-- Não altera nenhuma tabela existente: só copia seis tabelas do Operon para um schema à
-- parte, que a API não expõe e sobre o qual ninguém tem privilégio. Cada execução cria um
-- conjunto novo, com data e hora no nome. A fase A não muda nenhuma linha destas tabelas;
-- a cópia serve para comparação e como último recurso, além do backup da própria plataforma.
-- Para apagar depois (decisão humana):  drop schema oe_backup_pre_fase_a cascade;
-- ============================================================================
begin;
create schema if not exists oe_backup_pre_fase_a;
revoke all on schema oe_backup_pre_fase_a from public, anon, authenticated, service_role;
do $$
declare v text := to_char(clock_timestamp(), 'YYYYMMDD_HH24MISS'); t text; n bigint;
begin
  foreach t in array array['oe_edital','oe_rodada','oe_documento','oe_extracao','oe_evento','oe_seguidor_edital'] loop
    execute format('create table oe_backup_pre_fase_a.%I as select * from public.%I', t || '_' || v, t);
    execute format('select count(*) from oe_backup_pre_fase_a.%I', t || '_' || v) into n;
    raise notice 'copia: oe_backup_pre_fase_a.% (% linha(s))', t || '_' || v, n;
  end loop;
end $$;
revoke all on all tables in schema oe_backup_pre_fase_a from public, anon, authenticated, service_role;
commit;

select table_name as copia from information_schema.tables where table_schema = 'oe_backup_pre_fase_a' order by 1;
