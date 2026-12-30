SET ROLE authenticated; SET teste.curador = 'sim';
INSERT INTO public.oe_preenchimento (edital_id, campo, estado, valor) VALUES ('00000000-0000-4000-8000-000000000001', 'areas', 'preenchido', '["Ecologia"]');
DO $$ BEGIN ASSERT (SELECT count(*) FROM public.oe_preenchimento) = 1, 'curador lê e grava'; END $$;
SET teste.curador = 'nao';
DO $$ BEGIN
  ASSERT (SELECT count(*) FROM public.oe_preenchimento) = 0, 'quem não é curador não vê nada';
  BEGIN
    INSERT INTO public.oe_preenchimento (edital_id, campo, estado) VALUES ('00000000-0000-4000-8000-000000000001', 'objetivo', 'falhou');
    RAISE EXCEPTION 'não curador gravou';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
RESET ROLE; SET ROLE anon;
DO $$ BEGIN
  PERFORM 1 FROM public.oe_preenchimento;
  RAISE EXCEPTION 'visitante leu a tabela';
EXCEPTION WHEN insufficient_privilege THEN NULL; END $$;
RESET ROLE;
DO $$ BEGIN
  INSERT INTO public.oe_preenchimento (edital_id, campo, estado) VALUES ('00000000-0000-4000-8000-000000000001', 'objetivo', 'qualquer');
  RAISE EXCEPTION 'estado inválido aceito';
EXCEPTION WHEN check_violation THEN NULL; END $$;
