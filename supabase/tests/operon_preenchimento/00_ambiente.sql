DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN CREATE ROLE service_role BYPASSRLS; END IF;
END $$;
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
CREATE TABLE public.oe_edital (id uuid PRIMARY KEY);
INSERT INTO public.oe_edital VALUES ('00000000-0000-4000-8000-000000000001');
CREATE FUNCTION public.oe_is_curador() RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT current_setting('teste.curador', true) = 'sim' $$;
-- O Supabase concede tudo por padrão a tabelas novas: a migração precisa retirar o acesso anônimo.
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated, service_role;
