-- ============================================================================
-- Operon · fase A · RESTAURAÇÃO da cópia de segurança prévia (ÚLTIMO RECURSO)
--
-- NÃO faz parte da implantação normal. A fase A não altera linhas existentes e se desfaz
-- sozinha se alterar; o caminho normal de volta é reverter_v2_2.sql. Use esta restauração
-- só se, depois da fase A, linhas das seis tabelas copiadas tiverem sido alteradas ou
-- apagadas indevidamente. Rodar no SQL Editor, apenas com aprovação de Alessandro, com a
-- coleta e a curadoria paradas.
--
-- O que faz, em uma transação, usando o conjunto MAIS RECENTE do manifesto:
--   · devolve ao conteúdo da cópia as linhas que mudaram;
--   · reinsere as linhas que sumiram;
--   · NÃO apaga linhas criadas depois da cópia: apenas as conta (apagar é decisão humana).
-- Colunas criadas depois da cópia (as novas de oe_rodada) não são tocadas.
-- Durante a restauração os triggers de usuário das seis tabelas ficam desligados, para que
-- updated_at e arquivamento voltem exatamente como estavam; são religados antes do commit.
-- Para restaurar outro conjunto, troque a consulta de v_conj abaixo.
-- ============================================================================
begin;
set local lock_timeout = '5s';
lock table public.oe_edital, public.oe_documento, public.oe_rodada, public.oe_extracao,
           public.oe_evento, public.oe_seguidor_edital in access exclusive mode;

do $$
declare
  v_conj text; t text; v_copia text; v_pk text; v_cols text; v_set text; v_on text;
  n_ins bigint; n_upd bigint; n_ext bigint; n_dif bigint; v_dif text; tr record;
begin
  select max(conjunto) into v_conj from oe_backup_pre_fase_a.manifesto where conferido;
  if v_conj is null then raise exception 'Nao ha copia de seguranca conferida para restaurar.'; end if;
  raise notice 'restaurando o conjunto %', v_conj;

  create temp table _fa_triggers_restore on commit drop as select tgrelid, tgname, tgenabled from pg_trigger where not tgisinternal;

  -- mães antes das filhas
  foreach t in array array['oe_edital','oe_documento','oe_rodada','oe_extracao','oe_evento','oe_seguidor_edital'] loop
    select copia into v_copia from oe_backup_pre_fase_a.manifesto where conjunto = v_conj and tabela = t;
    if v_copia is null then raise exception 'O conjunto % nao tem copia de %.', v_conj, t; end if;
    execute format('alter table public.%I disable trigger user', t);

    select string_agg(format('d.%1$I = s.%1$I', a.attname), ' and ') into v_on
      from pg_index i join pg_attribute a on a.attrelid = i.indrelid and a.attnum = any (i.indkey)
     where i.indrelid = format('public.%I', t)::regclass and i.indisprimary;
    select string_agg(quote_ident(column_name), ', ' order by ordinal_position),
           string_agg(format('%1$I = s.%1$I', column_name), ', ' order by ordinal_position)
      into v_cols, v_set
      from information_schema.columns where table_schema = 'oe_backup_pre_fase_a' and table_name = v_copia;
    select string_agg(format('s.%I is distinct from d.%I', column_name, column_name), ' or ') into v_pk
      from information_schema.columns where table_schema = 'oe_backup_pre_fase_a' and table_name = v_copia;

    execute format('update public.%I d set %s from oe_backup_pre_fase_a.%I s where %s and (%s)', t, v_set, v_copia, v_on, v_pk);
    get diagnostics n_upd = row_count;
    execute format('insert into public.%I (%s) select %s from oe_backup_pre_fase_a.%I s where not exists (select 1 from public.%I d where %s)',
                   t, v_cols, v_cols, v_copia, t, v_on);
    get diagnostics n_ins = row_count;
    execute format('select count(*) from public.%I d where not exists (select 1 from oe_backup_pre_fase_a.%I s where %s)', t, v_copia, v_on) into n_ext;
    -- Toda linha da copia tem de existir e bater coluna a coluna, mesmo quando ha linhas novas.
    execute format('select count(*) from oe_backup_pre_fase_a.%I s left join public.%I d on %s where d.tableoid is null or (%s)',
                   v_copia,t,v_on,v_pk) into n_dif;
    if n_dif <> 0 then
      raise exception 'Restauracao de % incompleta: % linha(s) da copia diferem. Transacao inteira desfeita.',t,n_dif;
    end if;
    for tr in select * from _fa_triggers_restore where tgrelid = format('public.%I',t)::regclass loop
      execute format('alter table public.%I %s trigger %I',t,
        case tr.tgenabled when 'D' then 'disable' when 'R' then 'enable replica' when 'A' then 'enable always' else 'enable' end, tr.tgname);
    end loop;
    raise notice '%: % linha(s) devolvida(s) ao conteudo da copia, % reinserida(s), % criada(s) depois da copia e mantida(s)', t, n_upd, n_ins, n_ext;
  end loop;

  -- confere: tirando as linhas criadas depois da cópia, tudo tem de bater com o manifesto
  select string_agg(i.tabela || ' (' || i.linhas || ' x ' || m.linhas || ')', ', ') into v_dif
    from oe_backup_pre_fase_a.impressao() i join oe_backup_pre_fase_a.manifesto m on m.conjunto = v_conj and m.tabela = i.tabela
   where i.impressao is distinct from m.impressao;
  if v_dif is not null then
    raise notice 'ATENCAO: ainda diferem da copia (ha linhas criadas depois dela): %', v_dif;
  else
    raise notice 'restauracao conferida: as seis tabelas estao identicas a copia %', v_conj;
  end if;
end $$;
commit;

select i.tabela, i.linhas as linhas_agora, m.linhas as linhas_na_copia, (i.impressao = m.impressao) as identica
  from oe_backup_pre_fase_a.impressao() i
  join oe_backup_pre_fase_a.manifesto m on m.tabela = i.tabela
 where m.conjunto = (select max(conjunto) from oe_backup_pre_fase_a.manifesto where conferido)
 order by 1;
