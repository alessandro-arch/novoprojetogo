-- Prova do problema: com as regras antigas, o gestor de B alcança os dados de A.
SELECT teste.igual('antes: gestor B vê os dois projetos', teste.como('b0000000-0000-4000-8000-000000000002', 'SELECT * FROM public.fomento_projects'), 2);
SELECT teste.igual('antes: gestor B edita projeto de A', teste.como('b0000000-0000-4000-8000-000000000002', $$UPDATE public.fomento_projects SET titulo='x' WHERE titulo='Projeto A'$$), 1);
SELECT teste.igual('antes: gestor B troca a própria instituição', teste.como('b0000000-0000-4000-8000-000000000002', $$UPDATE public.profiles SET fomento_org_id='a0000000-0000-4000-8000-000000000000' WHERE user_id=auth.uid()$$), 1);
SELECT teste.igual('antes: admin B apaga a instituição A (parcial)', teste.como('b0000000-0000-4000-8000-000000000001', $$DELETE FROM public.fomento_metas$$), 2);
