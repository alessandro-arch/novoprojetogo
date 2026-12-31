-- Perfil do pesquisador no Operon Fomento: campos da jornada em três etapas.
alter table public.oe_perfil
  add column if not exists orcid text,
  add column if not exists lattes_url text,
  add column if not exists bio text,
  add column if not exists palavras_chave text[] not null default '{}',
  add column if not exists projeto_atual text,
  add column if not exists instituicao_tipo text,
  add column if not exists orientacao text[] not null default '{}',
  add column if not exists procura text[] not null default '{}',
  add column if not exists municipio text,
  add column if not exists concluido_em timestamptz;

-- O perfil é pessoal: quem não entrou não precisa de nenhum acesso à tabela.
revoke all on public.oe_perfil from anon;
revoke truncate, references, trigger on public.oe_perfil from authenticated;
