-- ProjetoGO Fomento: cada instituição acessa somente os próprios dados.
--
-- Regra: superadmin acessa tudo; os demais papéis, só a instituição de profiles.fomento_org_id.
-- Registro sem instituição fica visível apenas para o superadmin.
-- Não altera nem apaga dados. Não toca em Service Desk (sd_*) nem em Operon (oe_*).
-- Reversão: supabase/tests/fomento_isolamento/reverter.sql

BEGIN;
SET LOCAL lock_timeout = '5s';

-- Interrompe se houver dado que ficaria invisível ou incoerente depois da mudança.
DO $$
DECLARE n int;
BEGIN
  SELECT (SELECT count(*) FROM public.fomento_projects WHERE organization_id IS NULL)
       + (SELECT count(*) FROM public.fomento_bolsistas WHERE organization_id IS NULL)
       + (SELECT count(*) FROM public.fomento_parcerias WHERE organization_id IS NULL)
       + (SELECT count(*) FROM public.fomento_metas WHERE organization_id IS NULL) INTO n;
  IF n > 0 THEN RAISE EXCEPTION 'Há % registro(s) do Fomento sem instituição. Corrija antes de aplicar.', n; END IF;
  SELECT count(*) INTO n FROM public.fomento_bolsistas b JOIN public.fomento_projects p ON p.id = b.project_id
   WHERE b.organization_id IS DISTINCT FROM p.organization_id;
  IF n > 0 THEN RAISE EXCEPTION 'Há % bolsista(s) ligados a projeto de outra instituição. Corrija antes de aplicar.', n; END IF;
  SELECT count(*) INTO n FROM public.profiles
   WHERE fomento_role IN ('admin','gestor','auditor','coordenador') AND fomento_org_id IS NULL;
  IF n > 0 THEN RAISE EXCEPTION 'Há % usuário(s) do Fomento sem instituição, que perderiam o acesso. Corrija antes de aplicar.', n; END IF;
END $$;

-- 1. Funções de decisão -------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.fomento_eh_superadmin()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.profiles WHERE user_id = auth.uid() AND fomento_role = 'superadmin');
$$;

-- _papeis: papéis que podem fazer a operação dentro da própria instituição.
CREATE OR REPLACE FUNCTION public.fomento_acessa_org(_org uuid, _papeis text[])
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.user_id = auth.uid()
      AND (p.fomento_role = 'superadmin'
           OR (p.fomento_role = ANY (_papeis) AND _org IS NOT NULL AND p.fomento_org_id = _org)));
$$;

CREATE OR REPLACE FUNCTION public.fomento_pode_ler(_org uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.fomento_acessa_org(_org, ARRAY['admin','gestor','auditor','coordenador']);
$$;
CREATE OR REPLACE FUNCTION public.fomento_pode_escrever(_org uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.fomento_acessa_org(_org, ARRAY['admin','gestor']);
$$;
CREATE OR REPLACE FUNCTION public.fomento_pode_administrar(_org uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.fomento_acessa_org(_org, ARRAY['admin']);
$$;

-- Instituição do projeto. Usada só pelas regras; não fica disponível para chamada direta.
CREATE OR REPLACE FUNCTION public.fomento_acessa_projeto(_projeto uuid, _papeis text[])
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.fomento_projects p
                 WHERE p.id = _projeto AND public.fomento_acessa_org(p.organization_id, _papeis));
$$;

-- Bolsista só pode apontar para projeto da mesma instituição.
CREATE OR REPLACE FUNCTION public.fomento_projeto_da_org(_projeto uuid, _org uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT _projeto IS NULL OR EXISTS (
    SELECT 1 FROM public.fomento_projects p
    WHERE p.id = _projeto AND p.organization_id IS NOT DISTINCT FROM _org
      AND public.fomento_pode_ler(p.organization_id));
$$;

-- Arquivos ficam em uploads/<id do projeto>/<arquivo>.
CREATE OR REPLACE FUNCTION public.fomento_acessa_arquivo(_nome text, _papeis text[])
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE partes text[] := string_to_array(_nome, '/');
BEGIN
  IF partes[1] IS DISTINCT FROM 'uploads' OR coalesce(array_length(partes, 1), 0) < 3
     OR partes[2] !~ '^[0-9a-fA-F]{8}(-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}$' THEN
    RETURN public.fomento_eh_superadmin();
  END IF;
  RETURN public.fomento_acessa_projeto(partes[2]::uuid, _papeis);
END;
$$;

DO $$
DECLARE f text;
BEGIN
  FOREACH f IN ARRAY ARRAY[
    'fomento_eh_superadmin()', 'fomento_acessa_org(uuid,text[])', 'fomento_pode_ler(uuid)',
    'fomento_pode_escrever(uuid)', 'fomento_pode_administrar(uuid)', 'fomento_acessa_projeto(uuid,text[])',
    'fomento_projeto_da_org(uuid,uuid)', 'fomento_acessa_arquivo(text,text[])'] LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION public.%s FROM PUBLIC, anon', f);
    EXECUTE format('GRANT EXECUTE ON FUNCTION public.%s TO authenticated, service_role', f);
  END LOOP;
END $$;

-- 2. Regras das tabelas -------------------------------------------------------------

DROP POLICY IF EXISTS fomento_projects_select ON public.fomento_projects;
DROP POLICY IF EXISTS fomento_projects_insert ON public.fomento_projects;
DROP POLICY IF EXISTS fomento_projects_update ON public.fomento_projects;
DROP POLICY IF EXISTS fomento_projects_delete ON public.fomento_projects;
CREATE POLICY fomento_projects_select ON public.fomento_projects FOR SELECT TO authenticated USING (public.fomento_pode_ler(organization_id));
CREATE POLICY fomento_projects_insert ON public.fomento_projects FOR INSERT TO authenticated WITH CHECK (public.fomento_pode_escrever(organization_id));
CREATE POLICY fomento_projects_update ON public.fomento_projects FOR UPDATE TO authenticated USING (public.fomento_pode_escrever(organization_id)) WITH CHECK (public.fomento_pode_escrever(organization_id));
CREATE POLICY fomento_projects_delete ON public.fomento_projects FOR DELETE TO authenticated USING (public.fomento_pode_administrar(organization_id));

DROP POLICY IF EXISTS fomento_bolsistas_select ON public.fomento_bolsistas;
DROP POLICY IF EXISTS fomento_bolsistas_insert ON public.fomento_bolsistas;
DROP POLICY IF EXISTS fomento_bolsistas_update ON public.fomento_bolsistas;
DROP POLICY IF EXISTS fomento_bolsistas_delete ON public.fomento_bolsistas;
CREATE POLICY fomento_bolsistas_select ON public.fomento_bolsistas FOR SELECT TO authenticated USING (public.fomento_pode_ler(organization_id));
CREATE POLICY fomento_bolsistas_insert ON public.fomento_bolsistas FOR INSERT TO authenticated WITH CHECK (public.fomento_pode_escrever(organization_id) AND public.fomento_projeto_da_org(project_id, organization_id));
CREATE POLICY fomento_bolsistas_update ON public.fomento_bolsistas FOR UPDATE TO authenticated USING (public.fomento_pode_escrever(organization_id)) WITH CHECK (public.fomento_pode_escrever(organization_id) AND public.fomento_projeto_da_org(project_id, organization_id));
CREATE POLICY fomento_bolsistas_delete ON public.fomento_bolsistas FOR DELETE TO authenticated USING (public.fomento_pode_administrar(organization_id));

DROP POLICY IF EXISTS fomento_parcerias_select ON public.fomento_parcerias;
DROP POLICY IF EXISTS fomento_parcerias_insert ON public.fomento_parcerias;
DROP POLICY IF EXISTS fomento_parcerias_update ON public.fomento_parcerias;
DROP POLICY IF EXISTS fomento_parcerias_delete ON public.fomento_parcerias;
CREATE POLICY fomento_parcerias_select ON public.fomento_parcerias FOR SELECT TO authenticated USING (public.fomento_pode_ler(organization_id));
CREATE POLICY fomento_parcerias_insert ON public.fomento_parcerias FOR INSERT TO authenticated WITH CHECK (public.fomento_pode_escrever(organization_id));
CREATE POLICY fomento_parcerias_update ON public.fomento_parcerias FOR UPDATE TO authenticated USING (public.fomento_pode_escrever(organization_id)) WITH CHECK (public.fomento_pode_escrever(organization_id));
CREATE POLICY fomento_parcerias_delete ON public.fomento_parcerias FOR DELETE TO authenticated USING (public.fomento_pode_administrar(organization_id));

DROP POLICY IF EXISTS fomento_metas_select ON public.fomento_metas;
DROP POLICY IF EXISTS fomento_metas_insert ON public.fomento_metas;
DROP POLICY IF EXISTS fomento_metas_update ON public.fomento_metas;
DROP POLICY IF EXISTS fomento_metas_delete ON public.fomento_metas;
CREATE POLICY fomento_metas_select ON public.fomento_metas FOR SELECT TO authenticated USING (public.fomento_pode_ler(organization_id));
CREATE POLICY fomento_metas_insert ON public.fomento_metas FOR INSERT TO authenticated WITH CHECK (public.fomento_pode_escrever(organization_id));
CREATE POLICY fomento_metas_update ON public.fomento_metas FOR UPDATE TO authenticated USING (public.fomento_pode_escrever(organization_id)) WITH CHECK (public.fomento_pode_escrever(organization_id));
CREATE POLICY fomento_metas_delete ON public.fomento_metas FOR DELETE TO authenticated USING (public.fomento_pode_administrar(organization_id));

-- Rubricas, equipe e documentos seguem a instituição do projeto.
DROP POLICY IF EXISTS fomento_rubricas_select ON public.fomento_rubricas;
DROP POLICY IF EXISTS fomento_rubricas_insert ON public.fomento_rubricas;
DROP POLICY IF EXISTS fomento_rubricas_update ON public.fomento_rubricas;
DROP POLICY IF EXISTS fomento_rubricas_delete ON public.fomento_rubricas;
CREATE POLICY fomento_rubricas_select ON public.fomento_rubricas FOR SELECT TO authenticated USING (public.fomento_acessa_projeto(project_id, ARRAY['admin','gestor','auditor','coordenador']));
CREATE POLICY fomento_rubricas_insert ON public.fomento_rubricas FOR INSERT TO authenticated WITH CHECK (public.fomento_acessa_projeto(project_id, ARRAY['admin','gestor']));
CREATE POLICY fomento_rubricas_update ON public.fomento_rubricas FOR UPDATE TO authenticated USING (public.fomento_acessa_projeto(project_id, ARRAY['admin','gestor'])) WITH CHECK (public.fomento_acessa_projeto(project_id, ARRAY['admin','gestor']));
CREATE POLICY fomento_rubricas_delete ON public.fomento_rubricas FOR DELETE TO authenticated USING (public.fomento_acessa_projeto(project_id, ARRAY['admin','gestor']));

DROP POLICY IF EXISTS fomento_team_select ON public.fomento_team;
DROP POLICY IF EXISTS fomento_team_insert ON public.fomento_team;
DROP POLICY IF EXISTS fomento_team_update ON public.fomento_team;
DROP POLICY IF EXISTS fomento_team_delete ON public.fomento_team;
CREATE POLICY fomento_team_select ON public.fomento_team FOR SELECT TO authenticated USING (public.fomento_acessa_projeto(project_id, ARRAY['admin','gestor','auditor','coordenador']));
CREATE POLICY fomento_team_insert ON public.fomento_team FOR INSERT TO authenticated WITH CHECK (public.fomento_acessa_projeto(project_id, ARRAY['admin','gestor']));
CREATE POLICY fomento_team_update ON public.fomento_team FOR UPDATE TO authenticated USING (public.fomento_acessa_projeto(project_id, ARRAY['admin','gestor'])) WITH CHECK (public.fomento_acessa_projeto(project_id, ARRAY['admin','gestor']));
CREATE POLICY fomento_team_delete ON public.fomento_team FOR DELETE TO authenticated USING (public.fomento_acessa_projeto(project_id, ARRAY['admin','gestor']));

DROP POLICY IF EXISTS fomento_docs_select ON public.fomento_documents;
DROP POLICY IF EXISTS fomento_docs_insert ON public.fomento_documents;
DROP POLICY IF EXISTS fomento_docs_delete ON public.fomento_documents;
CREATE POLICY fomento_docs_select ON public.fomento_documents FOR SELECT TO authenticated USING (public.fomento_acessa_projeto(project_id, ARRAY['admin','gestor','auditor','coordenador']));
CREATE POLICY fomento_docs_insert ON public.fomento_documents FOR INSERT TO authenticated WITH CHECK (public.fomento_acessa_projeto(project_id, ARRAY['admin','gestor']));
CREATE POLICY fomento_docs_delete ON public.fomento_documents FOR DELETE TO authenticated USING (public.fomento_acessa_projeto(project_id, ARRAY['admin']));

-- Instituições: só o superadmin cria e apaga; o admin vê e edita a própria.
DROP POLICY IF EXISTS fomento_orgs_select ON public.fomento_organizations;
DROP POLICY IF EXISTS fomento_orgs_insert ON public.fomento_organizations;
DROP POLICY IF EXISTS fomento_orgs_update ON public.fomento_organizations;
DROP POLICY IF EXISTS fomento_orgs_delete ON public.fomento_organizations;
CREATE POLICY fomento_orgs_select ON public.fomento_organizations FOR SELECT TO authenticated USING (public.fomento_pode_administrar(id));
CREATE POLICY fomento_orgs_insert ON public.fomento_organizations FOR INSERT TO authenticated WITH CHECK (public.fomento_eh_superadmin());
CREATE POLICY fomento_orgs_update ON public.fomento_organizations FOR UPDATE TO authenticated USING (public.fomento_pode_administrar(id)) WITH CHECK (public.fomento_pode_administrar(id));
CREATE POLICY fomento_orgs_delete ON public.fomento_organizations FOR DELETE TO authenticated USING (public.fomento_eh_superadmin());

DROP POLICY IF EXISTS fomento_invite_log_select ON public.fomento_invite_log;
DROP POLICY IF EXISTS fomento_invite_log_insert ON public.fomento_invite_log;
CREATE POLICY fomento_invite_log_select ON public.fomento_invite_log FOR SELECT TO authenticated USING (public.fomento_pode_administrar(organization_id));
CREATE POLICY fomento_invite_log_insert ON public.fomento_invite_log FOR INSERT TO authenticated WITH CHECK (public.fomento_pode_administrar(organization_id));

-- 3. Arquivos -----------------------------------------------------------------------

DROP POLICY IF EXISTS fomento_docs_storage_select ON storage.objects;
DROP POLICY IF EXISTS fomento_docs_storage_insert ON storage.objects;
DROP POLICY IF EXISTS fomento_docs_storage_delete ON storage.objects;
CREATE POLICY fomento_docs_storage_select ON storage.objects FOR SELECT TO authenticated USING (bucket_id = 'fomento-docs' AND public.fomento_acessa_arquivo(name, ARRAY['admin','gestor','auditor','coordenador']));
CREATE POLICY fomento_docs_storage_insert ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'fomento-docs' AND public.fomento_acessa_arquivo(name, ARRAY['admin','gestor']));
CREATE POLICY fomento_docs_storage_delete ON storage.objects FOR DELETE TO authenticated USING (bucket_id = 'fomento-docs' AND public.fomento_acessa_arquivo(name, ARRAY['admin']));

-- 4. Ninguém troca a própria instituição, o plano ou os papéis de outra ----------------

CREATE OR REPLACE FUNCTION public.fomento_protege_vinculo()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  papel_antigo text; org_antiga uuid; meu_papel text; minha_org uuid;
BEGIN
  IF TG_OP = 'UPDATE' THEN papel_antigo := OLD.fomento_role; org_antiga := OLD.fomento_org_id; END IF;
  IF NEW.fomento_role IS NOT DISTINCT FROM papel_antigo AND NEW.fomento_org_id IS NOT DISTINCT FROM org_antiga THEN
    RETURN NEW;
  END IF;
  IF auth.uid() IS NULL THEN RETURN NEW; END IF; -- servidor (service_role) e SQL Editor
  SELECT fomento_role, fomento_org_id INTO meu_papel, minha_org FROM public.profiles WHERE user_id = auth.uid();
  IF meu_papel = 'superadmin' THEN RETURN NEW; END IF;
  IF meu_papel IS DISTINCT FROM 'admin' OR minha_org IS NULL THEN
    RAISE EXCEPTION 'Somente administradores do Fomento podem alterar vínculo ou papel' USING ERRCODE = '42501';
  END IF;
  IF (org_antiga IS NOT NULL AND org_antiga <> minha_org) OR (NEW.fomento_org_id IS NOT NULL AND NEW.fomento_org_id <> minha_org)
     OR (NEW.fomento_role IS NOT NULL AND NEW.fomento_org_id IS NULL) OR (org_antiga IS NULL AND papel_antigo IS NOT NULL) THEN
    RAISE EXCEPTION 'O administrador só altera usuários da própria instituição' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_fomento_protege_vinculo ON public.profiles;
CREATE TRIGGER trg_fomento_protege_vinculo BEFORE INSERT OR UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.fomento_protege_vinculo();

CREATE OR REPLACE FUNCTION public.fomento_protege_organizacao()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL OR public.fomento_eh_superadmin() THEN RETURN NEW; END IF;
  IF (NEW.id, NEW.plan, NEW.status, NEW.emec_code, NEW.admin_user_id, NEW.admin_name, NEW.admin_email, NEW.admin_status)
     IS DISTINCT FROM
     (OLD.id, OLD.plan, OLD.status, OLD.emec_code, OLD.admin_user_id, OLD.admin_name, OLD.admin_email, OLD.admin_status) THEN
    RAISE EXCEPTION 'Plano, situação e responsável só podem ser alterados pelo superadministrador' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_fomento_protege_organizacao ON public.fomento_organizations;
CREATE TRIGGER trg_fomento_protege_organizacao BEFORE UPDATE ON public.fomento_organizations
  FOR EACH ROW EXECUTE FUNCTION public.fomento_protege_organizacao();
REVOKE ALL ON FUNCTION public.fomento_protege_vinculo() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.fomento_protege_organizacao() FROM PUBLIC, anon, authenticated;

-- 5. Gestão de usuários --------------------------------------------------------------

-- A tela já envia _org_id; a função antiga não aceitava esse parâmetro.
DROP FUNCTION IF EXISTS public.list_fomento_users();
CREATE OR REPLACE FUNCTION public.list_fomento_users(_org_id uuid DEFAULT NULL)
RETURNS TABLE(user_id uuid, email text, full_name text, fomento_role text, fomento_org_id uuid)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT p.user_id, p.email, p.full_name, p.fomento_role, p.fomento_org_id
  FROM public.profiles p
  WHERE p.fomento_role IS NOT NULL
    AND public.fomento_pode_administrar(p.fomento_org_id)
    AND (_org_id IS NULL OR p.fomento_org_id = _org_id);
$$;

-- Ao dar acesso, grava também a instituição; ao remover, desfaz o vínculo.
DROP FUNCTION IF EXISTS public.set_fomento_role(uuid, text);
CREATE OR REPLACE FUNCTION public.set_fomento_role(_target_user_id uuid, _role text, _org_id uuid DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE meu_papel text; minha_org uuid; org_alvo uuid; destino uuid;
BEGIN
  SELECT fomento_role, fomento_org_id INTO meu_papel, minha_org FROM public.profiles WHERE user_id = auth.uid();
  IF meu_papel IS NULL OR meu_papel NOT IN ('superadmin','admin') THEN
    RAISE EXCEPTION 'Somente administradores do Fomento podem alterar papéis' USING ERRCODE = '42501';
  END IF;
  IF _role IS NOT NULL AND _role NOT IN ('superadmin','admin','gestor','auditor','coordenador') THEN
    RAISE EXCEPTION 'Papel inválido';
  END IF;
  SELECT fomento_org_id INTO org_alvo FROM public.profiles WHERE user_id = _target_user_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Usuário não encontrado'; END IF;
  IF _role IS NULL THEN
    UPDATE public.profiles SET fomento_role = NULL, fomento_org_id = NULL WHERE user_id = _target_user_id;
    RETURN;
  END IF;
  destino := coalesce(_org_id, org_alvo, minha_org);
  IF destino IS NULL AND meu_papel = 'superadmin' AND (SELECT count(*) FROM public.fomento_organizations) = 1 THEN
    SELECT id INTO destino FROM public.fomento_organizations;
  END IF;
  IF destino IS NULL AND _role <> 'superadmin' THEN
    RAISE EXCEPTION 'Informe a instituição do usuário';
  END IF;
  UPDATE public.profiles SET fomento_role = _role, fomento_org_id = destino WHERE user_id = _target_user_id;
END;
$$;
REVOKE ALL ON FUNCTION public.list_fomento_users(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.set_fomento_role(uuid, text, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.list_fomento_users(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.set_fomento_role(uuid, text, uuid) TO authenticated, service_role;

CREATE INDEX IF NOT EXISTS idx_fomento_projects_org ON public.fomento_projects (organization_id);
CREATE INDEX IF NOT EXISTS idx_fomento_bolsistas_org ON public.fomento_bolsistas (organization_id);
CREATE INDEX IF NOT EXISTS idx_fomento_parcerias_org ON public.fomento_parcerias (organization_id);

NOTIFY pgrst, 'reload schema';
COMMIT;
