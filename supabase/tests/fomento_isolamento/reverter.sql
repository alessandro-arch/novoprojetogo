-- Desfaz 20261230150000_fomento_isolamento_por_instituicao.sql e volta às regras anteriores.
-- ATENÇÃO: reabre o acesso entre instituições. Usar apenas com uma única instituição cadastrada.
BEGIN;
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
DROP TRIGGER IF EXISTS trg_fomento_protege_vinculo ON public.profiles;
DROP TRIGGER IF EXISTS trg_fomento_protege_organizacao ON public.fomento_organizations;
DROP FUNCTION IF EXISTS public.set_fomento_role(uuid, text, uuid);
DROP FUNCTION IF EXISTS public.list_fomento_users(uuid);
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
REVOKE ALL ON FUNCTION public.list_fomento_users() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.set_fomento_role(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.list_fomento_users() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.set_fomento_role(uuid, text) TO authenticated, service_role;
DROP FUNCTION IF EXISTS public.fomento_protege_vinculo(), public.fomento_protege_organizacao(),
  public.fomento_acessa_arquivo(text, text[]), public.fomento_projeto_da_org(uuid, uuid), public.fomento_acessa_projeto(uuid, text[]),
  public.fomento_pode_ler(uuid), public.fomento_pode_escrever(uuid), public.fomento_pode_administrar(uuid),
  public.fomento_acessa_org(uuid, text[]), public.fomento_eh_superadmin();
NOTIFY pgrst, 'reload schema';
COMMIT;
