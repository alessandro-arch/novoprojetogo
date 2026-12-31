-- Cria uma conta para cada organização que já tem o Operon ativo, para ninguém perder a entrada.
do $$
declare o record; conta uuid;
begin
  for o in
    select g.id, g.name, coalesce(c.dominios_email, '{}') as dominios
    from public.oe_org_config c join public.organizations g on g.id = c.organization_id
    where c.ativa and not exists (select 1 from public.acesso_contas a where a.nome = g.name)
  loop
    insert into public.acesso_contas (tipo, nome) values ('instituicao', o.name) returning id into conta;
    insert into public.acesso_modulos (conta_id, modulo) values (conta, 'operon');
    insert into public.acesso_dominios (conta_id, dominio)
      select conta, d from (select distinct lower(btrim(x, ' @')) d from unnest(o.dominios) x) t where d <> '';
    insert into public.acesso_emails (conta_id, email)
      select distinct conta, lower(u.email)
      from public.organization_members m join auth.users u on u.id = m.user_id
      where m.organization_id = o.id and m.status = 'ativo'
        and split_part(lower(u.email), '@', 2) not in (select dominio from public.acesso_dominios where conta_id = conta);
  end loop;
end $$;
