-- Contas (instituição ou pessoa), módulos contratados e quem entra em cada uma.
create table public.acesso_contas (
  id uuid primary key default gen_random_uuid(),
  tipo text not null check (tipo in ('instituicao','individual')),
  nome text not null check (length(btrim(nome)) > 1),
  status text not null default 'ativa' check (status in ('ativa','suspensa')),
  licencas integer check (licencas > 0),
  created_at timestamptz not null default now()
);
create table public.acesso_modulos (
  conta_id uuid not null references public.acesso_contas(id) on delete cascade,
  modulo text not null check (modulo in ('operon','gestao','editais','servicedesk')),
  valido_ate date,
  primary key (conta_id, modulo)
);
create table public.acesso_emails (
  conta_id uuid not null references public.acesso_contas(id) on delete cascade,
  email text not null check (email = lower(btrim(email)) and email ~ '^[^@ ]+@[^@ ]+\.[^@ ]+$'),
  primary key (conta_id, email)
);
create table public.acesso_dominios (
  conta_id uuid not null references public.acesso_contas(id) on delete cascade,
  dominio text not null check (
    dominio = lower(btrim(dominio)) and dominio ~ '^[a-z0-9-]+(\.[a-z0-9-]+)+$'
    and dominio not in ('gmail.com','hotmail.com','outlook.com','yahoo.com','yahoo.com.br','icloud.com','live.com','uol.com.br','bol.com.br')),
  primary key (conta_id, dominio)
);

-- Conta individual: um e-mail e nenhum domínio. Instituição: respeita o número de licenças.
create function public.acesso_validar_entrada() returns trigger
language plpgsql set search_path = public as $$
declare c public.acesso_contas; limite integer;
begin
  select * into c from public.acesso_contas where id = new.conta_id for update;
  if tg_table_name = 'acesso_dominios' then
    if c.tipo = 'individual' then raise exception 'Conta individual não aceita domínio'; end if;
    return new;
  end if;
  limite := case when c.tipo = 'individual' then 1 else c.licencas end;
  if limite is not null and (select count(*) from public.acesso_emails where conta_id = c.id) >= limite then
    raise exception 'Limite de licenças da conta atingido';
  end if;
  return new;
end $$;
create trigger acesso_emails_limite before insert on public.acesso_emails for each row execute function public.acesso_validar_entrada();
create trigger acesso_dominios_tipo before insert on public.acesso_dominios for each row execute function public.acesso_validar_entrada();

do $$ declare t text; begin
  foreach t in array array['acesso_contas','acesso_modulos','acesso_emails','acesso_dominios'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy %I on public.%I for all to authenticated using (public.has_role(auth.uid(), ''icca_admin'')) with check (public.has_role(auth.uid(), ''icca_admin''))', t || '_admin', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end $$;

-- Módulos de quem está conectado. Exige e-mail confirmado.
create function public.meus_modulos() returns setof text
language sql stable security definer set search_path = public as $$
  select distinct m.modulo
  from auth.users u
  join public.acesso_contas c on c.status = 'ativa' and (
    exists (select 1 from public.acesso_emails e where e.conta_id = c.id and e.email = lower(u.email))
    or exists (select 1 from public.acesso_dominios d where d.conta_id = c.id and d.dominio = split_part(lower(u.email), '@', 2)))
  join public.acesso_modulos m on m.conta_id = c.id
    and (m.valido_ate is null or m.valido_ate >= (now() at time zone 'America/Sao_Paulo')::date)
  where u.id = auth.uid() and u.email_confirmed_at is not null
$$;
revoke all on function public.meus_modulos() from public, anon;
grant execute on function public.meus_modulos() to authenticated;
