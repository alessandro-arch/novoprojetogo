\set super '''00000000-0000-4000-8000-000000000001'''
\set adminA '''a0000000-0000-4000-8000-000000000001'''
\set gestorA '''a0000000-0000-4000-8000-000000000002'''
\set auditorA '''a0000000-0000-4000-8000-000000000003'''
\set adminB '''b0000000-0000-4000-8000-000000000001'''
\set gestorB '''b0000000-0000-4000-8000-000000000002'''
\set novo '''c0000000-0000-4000-8000-000000000001'''

-- Leitura em todas as tabelas: cada papel vê 1 linha (a própria); superadmin vê 2; sem papel e anônimo, 0.
DO $$
DECLARE t text; u record;
BEGIN
  FOREACH t IN ARRAY ARRAY['fomento_projects','fomento_bolsistas','fomento_parcerias','fomento_metas','fomento_rubricas','fomento_team','fomento_documents'] LOOP
    FOR u IN SELECT * FROM (VALUES ('admin A','a0000000-0000-4000-8000-000000000001'::uuid,1),('gestor A','a0000000-0000-4000-8000-000000000002',1),
      ('auditor A','a0000000-0000-4000-8000-000000000003',1),('gestor B','b0000000-0000-4000-8000-000000000002',1),
      ('superadmin','00000000-0000-4000-8000-000000000001',2),('sem papel','c0000000-0000-4000-8000-000000000001',0),('anônimo',NULL,0)) v(nome,id,n) LOOP
      PERFORM teste.igual(format('%s lê %s', u.nome, t), teste.como(u.id, format('SELECT * FROM public.%I', t)), u.n);
    END LOOP;
    -- Gestor de B não altera nem apaga nada de A, mesmo mirando a tabela inteira.
    IF t <> 'fomento_documents' THEN
      PERFORM teste.igual(format('gestor B só atualiza a própria linha em %s', t), teste.como('b0000000-0000-4000-8000-000000000002', format('UPDATE public.%I SET id = id', t)), 1);
      PERFORM teste.igual(format('auditor A não atualiza %s', t), teste.como('a0000000-0000-4000-8000-000000000003', format('UPDATE public.%I SET id = id', t)), 0);
    END IF;
    IF t <> 'fomento_projects' THEN
      PERFORM teste.igual(format('admin B só apaga a própria linha em %s', t), teste.como('b0000000-0000-4000-8000-000000000001', format('DELETE FROM public.%I', t)), 1);
    END IF;
  END LOOP;
END $$;

-- Gravação cruzada
SELECT teste.igual('gestor A cria projeto em A', teste.como(:gestorA, $$INSERT INTO public.fomento_projects (titulo, organization_id) VALUES ('n','a0000000-0000-4000-8000-000000000000')$$), 1);
SELECT teste.igual('gestor A não cria projeto em B', teste.como(:gestorA, $$INSERT INTO public.fomento_projects (titulo, organization_id) VALUES ('n','b0000000-0000-4000-8000-000000000000')$$), -1);
SELECT teste.igual('gestor A não cria projeto sem instituição', teste.como(:gestorA, $$INSERT INTO public.fomento_projects (titulo) VALUES ('n')$$), -1);
SELECT teste.igual('auditor A não cria projeto', teste.como(:auditorA, $$INSERT INTO public.fomento_projects (titulo, organization_id) VALUES ('n','a0000000-0000-4000-8000-000000000000')$$), -1);
SELECT teste.igual('gestor A não transfere projeto para B', teste.como(:gestorA, $$UPDATE public.fomento_projects SET organization_id='b0000000-0000-4000-8000-000000000000'$$), -1);
SELECT teste.igual('gestor A não liga bolsista a projeto de B', teste.como(:gestorA, $$INSERT INTO public.fomento_bolsistas (nome_bolsista, project_id, organization_id) VALUES ('n','b0000000-0000-4000-8000-0000000000bb','a0000000-0000-4000-8000-000000000000')$$), -1);
SELECT teste.igual('gestor A cria bolsista sem projeto', teste.como(:gestorA, $$INSERT INTO public.fomento_bolsistas (nome_bolsista, organization_id) VALUES ('n','a0000000-0000-4000-8000-000000000000')$$), 1);
SELECT teste.igual('gestor A não põe rubrica em projeto de B', teste.como(:gestorA, $$INSERT INTO public.fomento_rubricas (project_id, tipo) VALUES ('b0000000-0000-4000-8000-0000000000bb','n')$$), -1);
SELECT teste.igual('gestor A não apaga projeto (como antes)', teste.como(:gestorA, 'DELETE FROM public.fomento_projects'), 0);
SELECT teste.igual('superadmin cria projeto em B', teste.como(:super, $$INSERT INTO public.fomento_projects (titulo, organization_id) VALUES ('n','b0000000-0000-4000-8000-000000000000')$$), 1);

-- Arquivos
SELECT teste.igual('auditor A lê só arquivo de A', teste.como(:auditorA, 'SELECT * FROM storage.objects'), 1);
SELECT teste.igual('superadmin lê todos os arquivos', teste.como(:super, 'SELECT * FROM storage.objects'), 3);
SELECT teste.igual('anônimo não lê arquivos', teste.como(NULL, 'SELECT * FROM storage.objects'), 0);
SELECT teste.igual('gestor A envia arquivo em A', teste.como(:gestorA, $$INSERT INTO storage.objects (bucket_id, name) VALUES ('fomento-docs','uploads/a0000000-0000-4000-8000-0000000000aa/2.pdf')$$), 1);
SELECT teste.igual('gestor A não envia arquivo em B', teste.como(:gestorA, $$INSERT INTO storage.objects (bucket_id, name) VALUES ('fomento-docs','uploads/b0000000-0000-4000-8000-0000000000bb/2.pdf')$$), -1);
SELECT teste.igual('caminho fora do padrão é recusado', teste.como(:gestorA, $$INSERT INTO storage.objects (bucket_id, name) VALUES ('fomento-docs','uploads/nao-uuid/2.pdf')$$), -1);
SELECT teste.igual('admin B não apaga arquivo de A', teste.como(:adminB, 'DELETE FROM storage.objects'), 1);

-- Instituições
SELECT teste.igual('admin A vê só a própria instituição', teste.como(:adminA, 'SELECT * FROM public.fomento_organizations'), 1);
SELECT teste.igual('admin A não cria instituição', teste.como(:adminA, $$INSERT INTO public.fomento_organizations (name) VALUES ('n')$$), -1);
SELECT teste.igual('admin A não apaga instituição', teste.como(:adminA, 'DELETE FROM public.fomento_organizations'), 0);
SELECT teste.igual('admin A altera a própria sigla', teste.como(:adminA, $$UPDATE public.fomento_organizations SET sigla='Z'$$), 1);
SELECT teste.igual('admin A não muda o próprio plano', teste.como(:adminA, $$UPDATE public.fomento_organizations SET plan='pro'$$), -1);
SELECT teste.igual('superadmin muda plano', teste.como(:super, $$UPDATE public.fomento_organizations SET plan='pro'$$), 2);
SELECT teste.igual('admin A vê só o próprio histórico de convites', teste.como(:adminA, 'SELECT * FROM public.fomento_invite_log'), 1);

-- Vínculo e papel
SELECT teste.igual('gestor B não troca a própria instituição', teste.como(:gestorB, $$UPDATE public.profiles SET fomento_org_id='a0000000-0000-4000-8000-000000000000' WHERE user_id=auth.uid()$$), -1);
SELECT teste.igual('gestor B não vira admin', teste.como(:gestorB, $$UPDATE public.profiles SET fomento_role='admin' WHERE user_id=auth.uid()$$), -1);
SELECT teste.igual('sem papel não se vincula', teste.como(:novo, $$UPDATE public.profiles SET fomento_org_id='a0000000-0000-4000-8000-000000000000' WHERE user_id=auth.uid()$$), -1);
SELECT teste.igual('edição comum do perfil continua', teste.como(:gestorB, $$UPDATE public.profiles SET full_name='n' WHERE user_id=auth.uid()$$), 1);
SELECT teste.igual('admin A dá acesso a usuário novo', teste.como(:adminA, $$SELECT public.set_fomento_role('c0000000-0000-4000-8000-000000000001','gestor')$$), 1);
SELECT teste.igual('admin A não rebaixa usuário de B', teste.como(:adminA, $$SELECT public.set_fomento_role('b0000000-0000-4000-8000-000000000002',NULL)$$), -1);
SELECT teste.igual('admin A não vincula usuário a B', teste.como(:adminA, $$SELECT public.set_fomento_role('c0000000-0000-4000-8000-000000000001','gestor','b0000000-0000-4000-8000-000000000000')$$), -1);
SELECT teste.igual('admin A não cria superadmin', teste.como(:adminA, $$SELECT public.set_fomento_role('a0000000-0000-4000-8000-000000000002','superadmin')$$), -1);
SELECT teste.igual('admin A não remove superadmin', teste.como(:adminA, $$SELECT public.set_fomento_role('00000000-0000-4000-8000-000000000001',NULL)$$), -1);
SELECT teste.igual('gestor A não define papel', teste.como(:gestorA, $$SELECT public.set_fomento_role('c0000000-0000-4000-8000-000000000001','gestor')$$), -1);
SELECT teste.igual('anônimo não define papel', teste.como(NULL, $$SELECT public.set_fomento_role('c0000000-0000-4000-8000-000000000001','gestor')$$), -1);
SELECT teste.igual('superadmin precisa informar instituição quando há várias', teste.como(:super, $$SELECT public.set_fomento_role('c0000000-0000-4000-8000-000000000001','gestor')$$), -1);
SELECT teste.igual('superadmin vincula a B', teste.como(:super, $$SELECT public.set_fomento_role('c0000000-0000-4000-8000-000000000001','gestor','b0000000-0000-4000-8000-000000000000')$$), 1);
SELECT teste.igual('admin A lista só usuários de A', teste.como(:adminA, 'SELECT * FROM public.list_fomento_users()'), 3);
SELECT teste.igual('admin A não lista usuários de B', teste.como(:adminA, $$SELECT * FROM public.list_fomento_users('b0000000-0000-4000-8000-000000000000')$$), 0);
SELECT teste.igual('superadmin lista todos', teste.como(:super, 'SELECT * FROM public.list_fomento_users(NULL)'), 6);

-- O vínculo gravado funciona de ponta a ponta (sem desfazer entre os passos).
BEGIN;
SELECT set_config('request.jwt.claim.sub', :adminA, true); SET LOCAL ROLE authenticated;
SELECT public.set_fomento_role('c0000000-0000-4000-8000-000000000001','gestor');
RESET ROLE;
SELECT teste.igual('usuário convidado por A vê só o projeto de A', teste.como(:novo, $$SELECT * FROM public.fomento_projects WHERE titulo='Projeto A'$$), 1);
SELECT teste.igual('usuário convidado por A não vê B', teste.como(:novo, $$SELECT * FROM public.fomento_projects WHERE titulo='Projeto B'$$), 0);
ROLLBACK;
