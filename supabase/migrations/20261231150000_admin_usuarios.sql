-- Painel "Usuários": leitura reunida de todas as pessoas e edição de dados cadastrais. Só administrador da plataforma.
create or replace function public.admin_usuarios() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.has_role(auth.uid(), 'icca_admin') then raise exception 'Acesso restrito ao administrador.' using errcode = '42501'; end if;
  return (
    with sd as (
      select user_id, organization_id, 'Aluno' as tipo, enrollment, status, full_name, email, phone from public.sd_students
      union all select user_id, organization_id, 'Docente', enrollment, status, full_name, personal_email, phone from public.sd_faculty
      union all select user_id, organization_id, 'Técnico', enrollment, status, full_name, email, null from public.sd_staff
      union all select user_id, organization_id, 'Equipe: ' || role, null, status, null, null, null from public.sd_members
    ),
    contas as (
      select c.id, c.nome, c.tipo, c.status,
        (select coalesce(jsonb_agg(m.modulo order by m.modulo), '[]') from public.acesso_modulos m where m.conta_id = c.id) as modulos
      from public.acesso_contas c
    ),
    pessoas as (
      select jsonb_build_object(
        'id', u.id, 'email', lower(u.email), 'confirmado', u.email_confirmed_at is not null,
        'ultimo_acesso', u.last_sign_in_at,
        'duas_etapas', exists (select 1 from auth.mfa_factors f where f.user_id = u.id and f.status::text = 'verified'),
        'nome', coalesce(nullif(p.full_name, ''), (select max(full_name) from sd where sd.user_id = u.id)),
        'telefone', p.phone, 'whatsapp', p.whatsapp, 'cargo', p.professional_position, 'vinculo', p.institution_affiliation,
        'papeis', (select coalesce(jsonb_agg(r.role::text), '[]') from public.user_roles r where r.user_id = u.id),
        'fomento', p.fomento_role,
        'curador', exists (select 1 from public.oe_curador k where k.user_id = u.id),
        'gestao', (select coalesce(jsonb_agg(jsonb_build_object('org', o.name, 'papel', m.role::text, 'status', m.status)), '[]')
                   from public.organization_members m join public.organizations o on o.id = m.organization_id where m.user_id = u.id),
        'servicedesk', (select coalesce(jsonb_agg(jsonb_build_object('org', o.name, 'tipo', sd.tipo, 'matricula', sd.enrollment, 'status', sd.status)), '[]')
                        from sd join public.organizations o on o.id = sd.organization_id where sd.user_id = u.id),
        'contas', (select coalesce(jsonb_agg(to_jsonb(c)), '[]') from contas c where
                     exists (select 1 from public.acesso_emails e where e.conta_id = c.id and lower(e.email) = lower(u.email))
                     or exists (select 1 from public.acesso_dominios d where d.conta_id = c.id and d.dominio = split_part(lower(u.email), '@', 2)))
      ) as pessoa
      from auth.users u left join public.profiles p on p.user_id = u.id
      union all
      -- Pré-cadastrados no Service Desk que ainda não criaram a conta.
      select jsonb_build_object('id', null, 'email', lower(nullif(sd.email, '')), 'nome', sd.full_name, 'telefone', sd.phone,
        'papeis', '[]'::jsonb, 'gestao', '[]'::jsonb, 'contas', '[]'::jsonb,
        'servicedesk', jsonb_build_array(jsonb_build_object('org', o.name, 'tipo', sd.tipo, 'matricula', sd.enrollment, 'status', sd.status)))
      from sd join public.organizations o on o.id = sd.organization_id
      where sd.user_id is null and sd.full_name is not null
    )
    select coalesce(jsonb_agg(pessoa), '[]') from pessoas
  );
end $$;

-- Altera somente dados de contato e identificação. Não muda e-mail, senha, papel nem acesso.
create or replace function public.admin_editar_usuario(p_user uuid, p_dados jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare campos text[];
begin
  if not public.has_role(auth.uid(), 'icca_admin') then raise exception 'Acesso restrito ao administrador.' using errcode = '42501'; end if;
  if not exists (select 1 from auth.users where id = p_user) then raise exception 'Pessoa sem cadastro.'; end if;
  select array_agg(k) into campos from jsonb_object_keys(p_dados) k;
  if campos is null or not campos <@ array['nome','telefone','whatsapp','cargo','vinculo'] then raise exception 'Campo não permitido.'; end if;
  if p_dados ? 'nome' and length(btrim(coalesce(p_dados->>'nome', ''))) < 2 then raise exception 'Informe o nome.'; end if;
  insert into public.profiles (user_id, email) select id, email from auth.users where id = p_user
    and not exists (select 1 from public.profiles where user_id = p_user);
  update public.profiles set
    full_name = case when p_dados ? 'nome' then btrim(p_dados->>'nome') else full_name end,
    phone = case when p_dados ? 'telefone' then nullif(btrim(p_dados->>'telefone'), '') else phone end,
    whatsapp = case when p_dados ? 'whatsapp' then nullif(btrim(p_dados->>'whatsapp'), '') else whatsapp end,
    professional_position = case when p_dados ? 'cargo' then nullif(btrim(p_dados->>'cargo'), '') else professional_position end,
    institution_affiliation = case when p_dados ? 'vinculo' then nullif(btrim(p_dados->>'vinculo'), '') else institution_affiliation end,
    updated_at = now()
  where user_id = p_user;
  insert into public.audit_logs (user_id, action, entity, entity_id, metadata_json)
    values (auth.uid(), 'admin_editar_usuario', 'profiles', p_user, jsonb_build_object('campos', campos));
end $$;

revoke all on function public.admin_usuarios(), public.admin_editar_usuario(uuid, jsonb) from public, anon;
grant execute on function public.admin_usuarios(), public.admin_editar_usuario(uuid, jsonb) to authenticated;
