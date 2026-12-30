DO $$
BEGIN
  ASSERT (SELECT palavras_chave = ARRAY['ajuste do curador'] FROM public.oe_edital WHERE id = '07db93f4-a8ea-45bc-a7e3-827b4f373f8e'), 'o ajuste do curador é preservado';
  ASSERT (SELECT count(*) FROM public.oe_edital WHERE cardinality(palavras_chave) >= 1) = 22, 'nenhuma ficha a mais';
END $$;
