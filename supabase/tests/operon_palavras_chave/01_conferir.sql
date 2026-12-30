DO $$
BEGIN
  ASSERT (SELECT count(*) FROM public.oe_edital WHERE cardinality(palavras_chave) >= 3 AND cardinality(termos_proximos) >= 1) = 22, 'as 22 fichas devem ser preenchidas';
  ASSERT (SELECT palavras_chave = '{}' AND termos_proximos = '{}' FROM public.oe_edital WHERE titulo = 'fora da lista'), 'outras fichas ficam vazias';
  ASSERT (SELECT 'ecossistemas' = ANY (palavras_chave) AND 'saúde do solo' = ANY (termos_proximos) FROM public.oe_edital WHERE id = '07db93f4-a8ea-45bc-a7e3-827b4f373f8e'), 'conteúdo da ficha CAPES 29/2026';
  ASSERT NOT EXISTS (SELECT 1 FROM public.oe_edital, unnest(palavras_chave || termos_proximos) t WHERE t = '' OR t <> btrim(t) OR t ~ '[;,]'), 'termos limpos';
  ASSERT (SELECT count(*) FROM public.oe_edital WHERE situacao = 'aberto') = 22, 'a situação não muda';
END $$;
