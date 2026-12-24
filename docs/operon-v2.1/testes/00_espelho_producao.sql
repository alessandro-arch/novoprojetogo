-- Espelho mínimo do banco de produção do ProjetoGO, para teste ISOLADO.
-- Montado a partir das definições reais lidas em 24/12/2026 (colunas, checks, FKs, RLS,
-- políticas e privilégios padrão das tabelas oe_*). Nenhum dado real.
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
create role authenticator noinherit login;
grant anon, authenticated, service_role to authenticator;

create schema auth;
grant usage on schema auth to anon, authenticated, service_role;
create table auth.users (id uuid primary key, email text);
create function auth.uid() returns uuid language sql stable as $$
  select nullif(coalesce(current_setting('request.jwt.claim.sub', true),
         (nullif(current_setting('request.jwt.claims', true),'')::jsonb ->> 'sub')), '')::uuid $$;

grant usage on schema public to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;

create type public.app_role as enum ('icca_admin','org_admin','edital_manager','proponente','reviewer');
create table public.user_roles (id uuid primary key default gen_random_uuid(), user_id uuid not null, role app_role not null);
alter table public.user_roles enable row level security;
create table public.profiles (user_id uuid primary key, email text, cpf_hash text);
alter table public.profiles enable row level security;
create policy profiles_proprio on public.profiles for select using (user_id = auth.uid());
create table public.organizations (id uuid primary key default gen_random_uuid(), nome text);

create function public.has_role(_user_id uuid, _role app_role) returns boolean
language sql stable security definer set search_path to 'public' as $$
  select exists (select 1 from public.user_roles where user_id = _user_id and role = _role) $$;
create function public.update_updated_at_column() returns trigger language plpgsql set search_path to 'public' as $$
begin new.updated_at = now(); return new; end $$;

create table public.oe_curador (id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  organization_id uuid references public.organizations(id) on delete cascade, created_at timestamptz not null default now());
create function public.oe_is_curador() returns boolean language sql stable security definer set search_path to 'public' as $$
  select exists (select 1 from public.oe_curador where user_id = auth.uid() and organization_id is null)
      or public.has_role(auth.uid(), 'icca_admin'::public.app_role) $$;

create table public.oe_fonte (id uuid primary key default gen_random_uuid(), slug text not null unique, nome text not null, url_base text not null,
  ativa boolean not null default true, ultima_coleta_em timestamptz, ultimo_ok_em timestamptz, falhas_seguidas integer not null default 0,
  ultimo_erro text, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  esfera text check (esfera is null or esfera in ('estadual','nacional')), uf text check (uf is null or uf ~ '^[A-Z]{2}$'));

create table public.oe_edital (
  id uuid primary key default gen_random_uuid(), fonte_id uuid not null references public.oe_fonte(id),
  numero text not null constraint oe_edital_numero_check check (numero <> ''), ano integer not null, titulo text not null, tipo text, categoria text,
  orgao text not null default '', chave_externa text not null, visto_ultima_vez_em timestamptz,
  situacao text not null default 'aberto' constraint oe_edital_situacao_check check (situacao = any (array['aberto','em_julgamento','encerrado','resultado','revogado'])),
  url_oficial text not null, publicado_em timestamptz,
  status_curadoria text not null default 'rascunho' constraint oe_edital_status_curadoria_check check (status_curadoria = any (array['rascunho','em_revisao','publicado','descartado'])),
  verificado_em timestamptz, verificado_por uuid references auth.users(id),
  objetivo text, recursos text, quem_pode text, contrapartida text, areas text[] not null default '{}',
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  arquivado_em timestamptz, arquivado_motivo text constraint oe_edital_arquivado_motivo_check check (arquivado_motivo is null or arquivado_motivo = any (array['faxina_manual','curador','resultado_final_30d','nasceu_encerrado'])),
  restricao_ies text, requisitos_ies text,
  abrangencia text constraint oe_edital_abrangencia_check check (abrangencia is null or abrangencia = any (array['estadual','nacional','internacional'])),
  resumo_tldr text, resumo_tldr_atualizado_em timestamptz,
  valor_total_reais numeric constraint oe_edital_valor_nao_negativo check (valor_total_reais is null or valor_total_reais >= 0),
  valor_tipo text constraint oe_edital_valor_tipo_valido check (valor_tipo is null or valor_tipo = any (array['total','estimado','por_agencia','nao_informado'])),
  valor_observacao text, valor_confirmado_em timestamptz, valor_confirmado_por uuid,
  constraint oe_edital_valor_coerente check (valor_tipo is null or (valor_tipo = any (array['total','estimado']) and valor_total_reais is not null) or valor_tipo = any (array['por_agencia','nao_informado'])),
  -- definição idêntica à de produção, com somente_publicas
  constraint oe_edital_restricao_ies_check check ((restricao_ies is null) or (restricao_ies = any (array['sem_restricao'::text, 'exclui_privadas_com_fins_lucrativos'::text, 'somente_publicas'::text, 'outra'::text, 'nao_informado'::text]))));
create trigger oe_edital_touch before update on public.oe_edital for each row execute function public.update_updated_at_column();

create table public.oe_rodada (id uuid primary key default gen_random_uuid(), edital_id uuid not null references public.oe_edital(id) on delete cascade,
  ordem integer not null default 1, abertura timestamptz, prazo_fim timestamptz, observacao text, texto_original text, resultado_em timestamptz,
  constraint oe_rodada_edital_id_ordem_key unique (edital_id, ordem));
create table public.oe_documento (id uuid primary key default gen_random_uuid(), edital_id uuid not null references public.oe_edital(id) on delete cascade,
  tipo text not null check (tipo = any (array['edital','retificacao','errata','adendo','anexo','resultado_preliminar','resultado_final','resultado_retificado','resultado_sem_efeito','outro'])),
  rotulo text not null, url text not null, formato text not null default 'pdf', hash_sha256 text, versao integer not null default 1,
  publicado_em timestamptz, visto_primeira_vez_em timestamptz not null default now(), substituido boolean not null default false,
  unique (edital_id, url, versao));
create table public.oe_evento (id uuid primary key default gen_random_uuid(), edital_id uuid not null references public.oe_edital(id) on delete cascade,
  tipo text not null, valor_anterior text, valor_novo text, documento_id uuid references public.oe_documento(id), ocorrido_em timestamptz not null default now(),
  chave_dedup text not null, liberado boolean not null default true, created_at timestamptz not null default now(),
  origem text not null default 'coleta' check (origem = any (array['coleta','carga_inicial'])), unique (edital_id, chave_dedup));
create table public.oe_extracao (id uuid primary key default gen_random_uuid(), edital_id uuid references public.oe_edital(id) on delete cascade,
  fonte_id uuid references public.oe_fonte(id), url_origem text, campo text not null, valor text,
  trecho_origem text constraint oe_extracao_trecho_origem_check check (char_length(trecho_origem) <= 200),
  documento_id uuid references public.oe_documento(id), pagina integer,
  confianca text not null check (confianca = any (array['alta','media','baixa'])),
  status text not null default 'pendente' check (status = any (array['pendente','aprovado','editado','descartado'])),
  revisado_por uuid references auth.users(id), revisado_em timestamptz, created_at timestamptz not null default now(),
  constraint oe_extracao_alvo check (edital_id is not null or (fonte_id is not null and url_origem is not null)));
create table public.oe_coleta (id uuid primary key default gen_random_uuid(), fonte_id uuid not null references public.oe_fonte(id),
  iniciou_em timestamptz not null default now(), terminou_em timestamptz, ok boolean, robots_status text, itens_vistos integer default 0, eventos_gerados integer default 0, erro text);
create table public.oe_snapshot (fonte_id uuid not null, chave text not null, hash_sha256 text not null, visto_em timestamptz not null default now(), alterado_em timestamptz not null default now(), primary key (fonte_id, chave));
create table public.oe_destinatario (id uuid primary key default gen_random_uuid(), user_id uuid references auth.users(id) on delete cascade, canal text not null, endereco text, ativo boolean default true, confirmado_em timestamptz, unique (user_id, canal));
create table public.oe_envio (id uuid primary key default gen_random_uuid(), evento_id uuid references public.oe_evento(id) on delete cascade, destinatario_id uuid references public.oe_destinatario(id) on delete cascade, canal text, status text, unique (evento_id, destinatario_id, canal));
create table public.oe_seguidor_edital (user_id uuid not null references auth.users(id) on delete cascade, edital_id uuid not null references public.oe_edital(id) on delete cascade,
  canal_email boolean not null default true, canal_telegram boolean not null default false, criado_em timestamptz not null default now(), primary key (user_id, edital_id));
create table public.oe_org_config (id uuid primary key default gen_random_uuid(), organization_id uuid, updated_at timestamptz not null default now());

-- RLS e políticas como em produção
do $$ declare t text; begin
  foreach t in array array['oe_fonte','oe_edital','oe_rodada','oe_documento','oe_evento','oe_extracao','oe_coleta','oe_snapshot','oe_destinatario','oe_envio','oe_seguidor_edital','oe_org_config','oe_curador'] loop
    execute format('alter table public.%I enable row level security', t);
  end loop; end $$;
create policy oe_fonte_leitura on public.oe_fonte for select using (true);
create policy oe_edital_curador_escreve on public.oe_edital for all using (oe_is_curador()) with check (oe_is_curador());
create policy oe_edital_publico on public.oe_edital for select using (status_curadoria = 'publicado' or oe_is_curador());
create policy oe_rodada_curador on public.oe_rodada for all using (oe_is_curador()) with check (oe_is_curador());
create policy oe_rodada_publica on public.oe_rodada for select using (exists (select 1 from oe_edital e where e.id = oe_rodada.edital_id and (e.status_curadoria = 'publicado' or oe_is_curador())));
create policy oe_documento_curador on public.oe_documento for all using (oe_is_curador()) with check (oe_is_curador());
create policy oe_documento_publico on public.oe_documento for select using (exists (select 1 from oe_edital e where e.id = oe_documento.edital_id and (e.status_curadoria = 'publicado' or oe_is_curador())));
create policy oe_evento_curador on public.oe_evento for all using (oe_is_curador()) with check (oe_is_curador());
create policy oe_extracao_curador on public.oe_extracao for all using (oe_is_curador()) with check (oe_is_curador());
create policy oe_coleta_curador on public.oe_coleta for select using (oe_is_curador());
create policy oe_snapshot_curador on public.oe_snapshot for select using (oe_is_curador());
create policy oe_seguidor_proprio on public.oe_seguidor_edital for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy oe_curador_proprio on public.oe_curador for select using (user_id = auth.uid());

-- Dados sintéticos
insert into auth.users values ('00000000-0000-0000-0000-00000000c001','curadora@exemplo.test'),
                              ('00000000-0000-0000-0000-00000000a001','pesquisador@exemplo.test'),
                              ('00000000-0000-0000-0000-00000000c002','outro.curador@exemplo.test');
insert into public.user_roles (user_id, role) values ('00000000-0000-0000-0000-00000000c001','icca_admin'), ('00000000-0000-0000-0000-00000000c002','icca_admin');
insert into public.profiles values ('00000000-0000-0000-0000-00000000a001','pesquisador@exemplo.test','hash');
insert into public.oe_fonte (id, slug, nome, url_base, esfera, uf) values ('00000000-0000-0000-0000-0000000000f1','fapes','FAPES','https://exemplo.test','estadual','ES');
insert into public.oe_edital (id, fonte_id, numero, ano, titulo, chave_externa, url_oficial, status_curadoria, objetivo, restricao_ies, valor_total_reais, valor_tipo, valor_confirmado_em, valor_confirmado_por) values
  ('00000000-0000-0000-0000-0000000000e1','00000000-0000-0000-0000-0000000000f1','01',2026,'Edital em rascunho','e1','https://exemplo.test/e1','rascunho','Objetivo curado','somente_publicas',null,null,null,null),
  ('00000000-0000-0000-0000-0000000000e2','00000000-0000-0000-0000-0000000000f1','02',2026,'Edital publicado','e2','https://exemplo.test/e2','publicado','Objetivo publicado','sem_restricao',1000,'total',now(),'00000000-0000-0000-0000-00000000c001'),
  ('00000000-0000-0000-0000-0000000000e3','00000000-0000-0000-0000-0000000000f1','03',2026,'Edital limpo','e3','https://exemplo.test/e3','em_revisao',null,'sem_restricao',500,'estimado',null,null),
  ('00000000-0000-0000-0000-0000000000e4','00000000-0000-0000-0000-0000000000f1','04',2026,'Edital com proposta pendente','e4','https://exemplo.test/e4','em_revisao',null,null,null,null,null,null);
insert into public.oe_rodada (id, edital_id, ordem, prazo_fim) values
  ('00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000000e1',1,'2027-02-16T02:59:00Z'),
  ('00000000-0000-0000-0000-0000000000a2','00000000-0000-0000-0000-0000000000e2',1,'2027-03-01T20:59:00Z');
insert into public.oe_documento (id, edital_id, tipo, rotulo, url) values
  ('00000000-0000-0000-0000-0000000000d1','00000000-0000-0000-0000-0000000000e1','edital','Edital','https://exemplo.test/e1.pdf'),
  ('00000000-0000-0000-0000-0000000000d2','00000000-0000-0000-0000-0000000000e1','anexo','Anexo IV','https://exemplo.test/e1-anexo4.pdf'),
  ('00000000-0000-0000-0000-0000000000d3','00000000-0000-0000-0000-0000000000e2','edital','Edital','https://exemplo.test/e2.pdf');
insert into public.oe_extracao (id, edital_id, campo, valor, trecho_origem, confianca) values
  ('00000000-0000-0000-0000-0000000000b1','00000000-0000-0000-0000-0000000000e4','restricao_ies_sugerida','exclui_privadas_com_fins_lucrativos','entidade sem fins lucrativos','alta');
insert into public.oe_seguidor_edital (user_id, edital_id) values ('00000000-0000-0000-0000-00000000a001','00000000-0000-0000-0000-0000000000e2');
