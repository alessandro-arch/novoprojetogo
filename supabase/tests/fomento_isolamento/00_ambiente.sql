-- Ambiente mínimo e descartável, com as regras de produção de 30/12/2026. Dados fictícios.
-- NUNCA executar no Supabase: cria papéis e esquemas próprios.
CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN BYPASSRLS;
CREATE SCHEMA auth; CREATE SCHEMA storage;
GRANT USAGE ON SCHEMA auth, storage, public TO anon, authenticated, service_role;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
CREATE TABLE auth.users (id uuid PRIMARY KEY, email text);
CREATE TABLE storage.objects (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), bucket_id text, name text);
CREATE TABLE public.fomento_organizations (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL, sigla text, emec_code text,
  plan text NOT NULL DEFAULT 'basic', admin_user_id uuid, admin_name text, admin_email text, status text NOT NULL DEFAULT 'ativo', admin_status text NOT NULL DEFAULT 'pendente');
CREATE TABLE public.profiles (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid UNIQUE, email text, full_name text,
  fomento_role text, fomento_org_id uuid REFERENCES public.fomento_organizations(id));
CREATE TABLE public.fomento_projects (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), titulo text NOT NULL, organization_id uuid REFERENCES public.fomento_organizations(id));
CREATE TABLE public.fomento_bolsistas (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), nome_bolsista text NOT NULL, project_id uuid REFERENCES public.fomento_projects(id), organization_id uuid REFERENCES public.fomento_organizations(id));
CREATE TABLE public.fomento_parcerias (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), titulo text NOT NULL, organization_id uuid REFERENCES public.fomento_organizations(id));
CREATE TABLE public.fomento_metas (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), ano int NOT NULL, organization_id uuid REFERENCES public.fomento_organizations(id) ON DELETE CASCADE, UNIQUE (organization_id, ano));
CREATE TABLE public.fomento_rubricas (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), project_id uuid NOT NULL REFERENCES public.fomento_projects(id) ON DELETE CASCADE, tipo text);
CREATE TABLE public.fomento_team (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), project_id uuid NOT NULL REFERENCES public.fomento_projects(id) ON DELETE CASCADE, nome text);
CREATE TABLE public.fomento_documents (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), project_id uuid NOT NULL REFERENCES public.fomento_projects(id) ON DELETE CASCADE, nome text);
CREATE TABLE public.fomento_invite_log (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL REFERENCES public.fomento_organizations(id) ON DELETE CASCADE, email text);
CREATE FUNCTION public.has_fomento_access(_user_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$ SELECT EXISTS (SELECT 1 FROM public.profiles WHERE user_id = _user_id AND fomento_role IN ('superadmin','admin','gestor','auditor','coordenador')) $$;
CREATE FUNCTION public.has_fomento_write_access(_user_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$ SELECT EXISTS (SELECT 1 FROM public.profiles WHERE user_id = _user_id AND fomento_role IN ('superadmin','admin','gestor')) $$;
CREATE FUNCTION public.has_fomento_admin(_user_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$ SELECT EXISTS (SELECT 1 FROM public.profiles WHERE user_id = _user_id AND fomento_role IN ('superadmin','admin')) $$;
CREATE FUNCTION public.validate_fomento_role() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _old text; _super boolean;
BEGIN
  IF auth.uid() IS NULL THEN RETURN NEW; END IF;
  IF TG_OP = 'INSERT' THEN _old := NULL; ELSE _old := OLD.fomento_role; END IF;
  IF NEW.fomento_role IS DISTINCT FROM _old THEN
    IF NOT public.has_fomento_admin(auth.uid()) THEN RAISE EXCEPTION 'Only fomento admins can change fomento roles'; END IF;
    SELECT EXISTS (SELECT 1 FROM public.profiles WHERE user_id = auth.uid() AND fomento_role = 'superadmin') INTO _super;
    IF (_old = 'superadmin' OR NEW.fomento_role = 'superadmin') AND NOT _super THEN RAISE EXCEPTION 'Only a superadmin can grant or revoke superadmin'; END IF;
  END IF;
  RETURN NEW;
END; $$;
CREATE TRIGGER trg_validate_fomento_role BEFORE INSERT OR UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.validate_fomento_role();
CREATE OR REPLACE FUNCTION public.set_fomento_role(_target_user_id uuid, _role text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT has_fomento_admin(auth.uid()) THEN RAISE EXCEPTION 'Only fomento admins can manage roles'; END IF;
  IF _role IS NOT NULL AND _role NOT IN ('superadmin','admin','gestor','auditor','coordenador') THEN
    RAISE EXCEPTION 'Role must be superadmin, admin, gestor, auditor, coordenador, or NULL';
  END IF;
  UPDATE public.profiles SET fomento_role = _role WHERE user_id = _target_user_id;
END;
$$;
CREATE OR REPLACE FUNCTION public.list_fomento_users()
RETURNS TABLE(user_id uuid, email text, full_name text, fomento_role text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT p.user_id, p.email, p.full_name, p.fomento_role FROM public.profiles p
  WHERE p.fomento_role IS NOT NULL AND public.has_fomento_admin(auth.uid());
$$;
DO $$ DECLARE t text; BEGIN
  FOR t IN SELECT format('%I.%I', schemaname, tablename) FROM pg_tables WHERE schemaname = 'public' OR (schemaname = 'storage') LOOP
    EXECUTE 'ALTER TABLE ' || t || ' ENABLE ROW LEVEL SECURITY';
    EXECUTE 'GRANT ALL ON ' || t || ' TO anon, authenticated, service_role';
  END LOOP;
END $$;
CREATE POLICY profiles_insert_own ON public.profiles FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY profiles_select_own ON public.profiles FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY profiles_update_own ON public.profiles FOR UPDATE TO authenticated USING (auth.uid() = user_id);
DROP POLICY IF EXISTS fomento_projects_select ON public.fomento_projects;
CREATE POLICY fomento_projects_select ON public.fomento_projects FOR SELECT TO authenticated USING (public.has_fomento_access(auth.uid()));
DROP POLICY IF EXISTS fomento_projects_insert ON public.fomento_projects;
CREATE POLICY fomento_projects_insert ON public.fomento_projects FOR INSERT TO authenticated WITH CHECK (public.has_fomento_write_access(auth.uid()));
DROP POLICY IF EXISTS fomento_projects_update ON public.fomento_projects;
CREATE POLICY fomento_projects_update ON public.fomento_projects FOR UPDATE TO authenticated USING (public.has_fomento_write_access(auth.uid()));
DROP POLICY IF EXISTS fomento_projects_delete ON public.fomento_projects;
CREATE POLICY fomento_projects_delete ON public.fomento_projects FOR DELETE TO authenticated USING (public.has_fomento_admin(auth.uid()));
DROP POLICY IF EXISTS fomento_bolsistas_select ON public.fomento_bolsistas;
CREATE POLICY fomento_bolsistas_select ON public.fomento_bolsistas FOR SELECT TO authenticated USING (public.has_fomento_access(auth.uid()));
DROP POLICY IF EXISTS fomento_bolsistas_insert ON public.fomento_bolsistas;
CREATE POLICY fomento_bolsistas_insert ON public.fomento_bolsistas FOR INSERT TO authenticated WITH CHECK (public.has_fomento_write_access(auth.uid()));
DROP POLICY IF EXISTS fomento_bolsistas_update ON public.fomento_bolsistas;
CREATE POLICY fomento_bolsistas_update ON public.fomento_bolsistas FOR UPDATE TO authenticated USING (public.has_fomento_write_access(auth.uid()));
DROP POLICY IF EXISTS fomento_bolsistas_delete ON public.fomento_bolsistas;
CREATE POLICY fomento_bolsistas_delete ON public.fomento_bolsistas FOR DELETE TO authenticated USING (public.has_fomento_admin(auth.uid()));
DROP POLICY IF EXISTS fomento_parcerias_select ON public.fomento_parcerias;
CREATE POLICY fomento_parcerias_select ON public.fomento_parcerias FOR SELECT TO authenticated USING (public.has_fomento_access(auth.uid()));
DROP POLICY IF EXISTS fomento_parcerias_insert ON public.fomento_parcerias;
CREATE POLICY fomento_parcerias_insert ON public.fomento_parcerias FOR INSERT TO authenticated WITH CHECK (public.has_fomento_write_access(auth.uid()));
DROP POLICY IF EXISTS fomento_parcerias_update ON public.fomento_parcerias;
CREATE POLICY fomento_parcerias_update ON public.fomento_parcerias FOR UPDATE TO authenticated USING (public.has_fomento_write_access(auth.uid()));
DROP POLICY IF EXISTS fomento_parcerias_delete ON public.fomento_parcerias;
CREATE POLICY fomento_parcerias_delete ON public.fomento_parcerias FOR DELETE TO authenticated USING (public.has_fomento_admin(auth.uid()));
DROP POLICY IF EXISTS fomento_metas_select ON public.fomento_metas;
CREATE POLICY fomento_metas_select ON public.fomento_metas FOR SELECT TO authenticated USING (public.has_fomento_access(auth.uid()));
DROP POLICY IF EXISTS fomento_metas_insert ON public.fomento_metas;
CREATE POLICY fomento_metas_insert ON public.fomento_metas FOR INSERT TO authenticated WITH CHECK (public.has_fomento_write_access(auth.uid()));
DROP POLICY IF EXISTS fomento_metas_update ON public.fomento_metas;
CREATE POLICY fomento_metas_update ON public.fomento_metas FOR UPDATE TO authenticated USING (public.has_fomento_write_access(auth.uid())) WITH CHECK (public.has_fomento_write_access(auth.uid()));
DROP POLICY IF EXISTS fomento_metas_delete ON public.fomento_metas;
CREATE POLICY fomento_metas_delete ON public.fomento_metas FOR DELETE TO authenticated USING (public.has_fomento_admin(auth.uid()));
DROP POLICY IF EXISTS fomento_rubricas_select ON public.fomento_rubricas;
CREATE POLICY fomento_rubricas_select ON public.fomento_rubricas FOR SELECT TO authenticated USING (public.has_fomento_access(auth.uid()));
DROP POLICY IF EXISTS fomento_rubricas_insert ON public.fomento_rubricas;
CREATE POLICY fomento_rubricas_insert ON public.fomento_rubricas FOR INSERT TO authenticated WITH CHECK (public.has_fomento_write_access(auth.uid()));
DROP POLICY IF EXISTS fomento_rubricas_update ON public.fomento_rubricas;
CREATE POLICY fomento_rubricas_update ON public.fomento_rubricas FOR UPDATE TO authenticated USING (public.has_fomento_write_access(auth.uid()));
DROP POLICY IF EXISTS fomento_rubricas_delete ON public.fomento_rubricas;
CREATE POLICY fomento_rubricas_delete ON public.fomento_rubricas FOR DELETE TO authenticated USING (public.has_fomento_write_access(auth.uid()));
DROP POLICY IF EXISTS fomento_team_select ON public.fomento_team;
CREATE POLICY fomento_team_select ON public.fomento_team FOR SELECT TO authenticated USING (public.has_fomento_access(auth.uid()));
DROP POLICY IF EXISTS fomento_team_insert ON public.fomento_team;
CREATE POLICY fomento_team_insert ON public.fomento_team FOR INSERT TO authenticated WITH CHECK (public.has_fomento_write_access(auth.uid()));
DROP POLICY IF EXISTS fomento_team_update ON public.fomento_team;
CREATE POLICY fomento_team_update ON public.fomento_team FOR UPDATE TO authenticated USING (public.has_fomento_write_access(auth.uid()));
DROP POLICY IF EXISTS fomento_team_delete ON public.fomento_team;
CREATE POLICY fomento_team_delete ON public.fomento_team FOR DELETE TO authenticated USING (public.has_fomento_write_access(auth.uid()));
DROP POLICY IF EXISTS fomento_docs_select ON public.fomento_documents;
CREATE POLICY fomento_docs_select ON public.fomento_documents FOR SELECT TO authenticated USING (public.has_fomento_access(auth.uid()));
DROP POLICY IF EXISTS fomento_docs_insert ON public.fomento_documents;
CREATE POLICY fomento_docs_insert ON public.fomento_documents FOR INSERT TO authenticated WITH CHECK (public.has_fomento_write_access(auth.uid()));
DROP POLICY IF EXISTS fomento_docs_delete ON public.fomento_documents;
CREATE POLICY fomento_docs_delete ON public.fomento_documents FOR DELETE TO authenticated USING (public.has_fomento_admin(auth.uid()));
DROP POLICY IF EXISTS fomento_orgs_select ON public.fomento_organizations;
CREATE POLICY fomento_orgs_select ON public.fomento_organizations FOR SELECT TO authenticated USING (public.has_fomento_admin(auth.uid()));
DROP POLICY IF EXISTS fomento_orgs_insert ON public.fomento_organizations;
CREATE POLICY fomento_orgs_insert ON public.fomento_organizations FOR INSERT TO authenticated WITH CHECK (public.has_fomento_admin(auth.uid()));
DROP POLICY IF EXISTS fomento_orgs_update ON public.fomento_organizations;
CREATE POLICY fomento_orgs_update ON public.fomento_organizations FOR UPDATE TO authenticated USING (public.has_fomento_admin(auth.uid()));
DROP POLICY IF EXISTS fomento_orgs_delete ON public.fomento_organizations;
CREATE POLICY fomento_orgs_delete ON public.fomento_organizations FOR DELETE TO authenticated USING (public.has_fomento_admin(auth.uid()));
DROP POLICY IF EXISTS fomento_invite_log_select ON public.fomento_invite_log;
CREATE POLICY fomento_invite_log_select ON public.fomento_invite_log FOR SELECT TO authenticated USING (public.has_fomento_admin(auth.uid()));
DROP POLICY IF EXISTS fomento_invite_log_insert ON public.fomento_invite_log;
CREATE POLICY fomento_invite_log_insert ON public.fomento_invite_log FOR INSERT TO authenticated WITH CHECK (public.has_fomento_admin(auth.uid()));
DROP POLICY IF EXISTS fomento_docs_storage_select ON storage.objects;
CREATE POLICY fomento_docs_storage_select ON storage.objects FOR SELECT TO authenticated USING (bucket_id = 'fomento-docs' AND public.has_fomento_access(auth.uid()));
DROP POLICY IF EXISTS fomento_docs_storage_insert ON storage.objects;
CREATE POLICY fomento_docs_storage_insert ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'fomento-docs' AND public.has_fomento_access(auth.uid()));
DROP POLICY IF EXISTS fomento_docs_storage_delete ON storage.objects;
CREATE POLICY fomento_docs_storage_delete ON storage.objects FOR DELETE TO authenticated USING (bucket_id = 'fomento-docs' AND public.has_fomento_admin(auth.uid()));

-- Dados fictícios: instituições A e B.
INSERT INTO public.fomento_organizations (id, name, sigla) VALUES ('a0000000-0000-4000-8000-000000000000','Instituição A','A'), ('b0000000-0000-4000-8000-000000000000','Instituição B','B');
INSERT INTO public.profiles (user_id, email, full_name, fomento_role, fomento_org_id) VALUES
  ('00000000-0000-4000-8000-000000000001','super@teste','Super','superadmin',NULL),
  ('a0000000-0000-4000-8000-000000000001','admin@a','Admin A','admin','a0000000-0000-4000-8000-000000000000'),
  ('a0000000-0000-4000-8000-000000000002','gestor@a','Gestor A','gestor','a0000000-0000-4000-8000-000000000000'),
  ('a0000000-0000-4000-8000-000000000003','auditor@a','Auditor A','auditor','a0000000-0000-4000-8000-000000000000'),
  ('b0000000-0000-4000-8000-000000000001','admin@b','Admin B','admin','b0000000-0000-4000-8000-000000000000'),
  ('b0000000-0000-4000-8000-000000000002','gestor@b','Gestor B','gestor','b0000000-0000-4000-8000-000000000000'),
  ('c0000000-0000-4000-8000-000000000001','novo@teste','Sem papel',NULL,NULL);
INSERT INTO public.fomento_projects (id, titulo, organization_id) VALUES
  ('a0000000-0000-4000-8000-0000000000aa','Projeto A','a0000000-0000-4000-8000-000000000000'), ('b0000000-0000-4000-8000-0000000000bb','Projeto B','b0000000-0000-4000-8000-000000000000');
INSERT INTO public.fomento_bolsistas (nome_bolsista, project_id, organization_id) SELECT 'Bolsista', id, organization_id FROM public.fomento_projects;
INSERT INTO public.fomento_parcerias (titulo, organization_id) SELECT 'Parceria', id FROM public.fomento_organizations;
INSERT INTO public.fomento_metas (ano, organization_id) SELECT 2026, id FROM public.fomento_organizations;
INSERT INTO public.fomento_invite_log (email, organization_id) SELECT 'x@teste', id FROM public.fomento_organizations;
INSERT INTO public.fomento_rubricas (project_id, tipo) SELECT id, 'Custeio' FROM public.fomento_projects;
INSERT INTO public.fomento_team (project_id, nome) SELECT id, 'Pessoa' FROM public.fomento_projects;
INSERT INTO public.fomento_documents (project_id, nome) SELECT id, 'Termo' FROM public.fomento_projects;
INSERT INTO storage.objects (bucket_id, name) SELECT 'fomento-docs', 'uploads/' || id || '/1_termo.pdf' FROM public.fomento_projects;
INSERT INTO storage.objects (bucket_id, name) VALUES ('fomento-docs', 'solto.pdf');

-- Apoio aos testes.
CREATE SCHEMA teste; GRANT USAGE ON SCHEMA teste TO PUBLIC;
CREATE TABLE teste.resultado (n serial, nome text); GRANT ALL ON teste.resultado TO PUBLIC; GRANT ALL ON SEQUENCE teste.resultado_n_seq TO PUBLIC;
-- Executa como o usuário e devolve quantas linhas foram afetadas, ou -1 se foi barrado. Sempre desfaz.
CREATE FUNCTION teste.como(_u uuid, _sql text) RETURNS int LANGUAGE plpgsql AS $$
DECLARE n int := -1;
BEGIN
  BEGIN
    PERFORM set_config('request.jwt.claim.sub', coalesce(_u::text, ''), true);
    EXECUTE CASE WHEN _u IS NULL THEN 'SET LOCAL ROLE anon' ELSE 'SET LOCAL ROLE authenticated' END;
    EXECUTE _sql; GET DIAGNOSTICS n = ROW_COUNT;
    RAISE EXCEPTION USING ERRCODE = 'TT000', MESSAGE = n::text;
  EXCEPTION
    WHEN SQLSTATE 'TT000' THEN n := SQLERRM::int;
    WHEN insufficient_privilege OR raise_exception THEN n := -1;
  END;
  RETURN n;
END; $$;
CREATE FUNCTION teste.igual(_nome text, _obtido int, _esperado int) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF _obtido IS DISTINCT FROM _esperado THEN RAISE EXCEPTION 'FALHOU: % (esperado %, obtido %)', _nome, _esperado, _obtido; END IF;
  INSERT INTO teste.resultado (nome) VALUES (_nome);
END; $$;
