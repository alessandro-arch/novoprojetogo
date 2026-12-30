-- Operon Fomento: registro do preenchimento automático das fichas, campo a campo.
-- Guarda o que a IA preencheu, o trecho do edital que comprova e o que não foi possível ler. Só curadores enxergam.
-- Não altera nenhuma ficha. Pode ser executada mais de uma vez.
DO $mig$
BEGIN
  IF to_regclass('public.oe_edital') IS NULL OR to_regprocedure('public.oe_is_curador()') IS NULL THEN
    RAISE NOTICE 'Operon não existe neste banco: nada a fazer';
    RETURN;
  END IF;

  CREATE TABLE IF NOT EXISTS public.oe_preenchimento (
    edital_id uuid NOT NULL REFERENCES public.oe_edital(id) ON DELETE CASCADE,
    campo text NOT NULL,
    estado text NOT NULL CHECK (estado IN ('preenchido', 'proposto', 'nao_consta', 'falhou')),
    valor jsonb,
    trecho text CHECK (char_length(trecho) <= 200),
    motivo text,
    modelo text,
    atualizado_em timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (edital_id, campo)
  );
  COMMENT ON TABLE public.oe_preenchimento IS 'Preenchimento automático das fichas por IA, com o trecho de origem. "proposto" aguarda homologação em edital já publicado.';

  ALTER TABLE public.oe_preenchimento ENABLE ROW LEVEL SECURITY;
  DROP POLICY IF EXISTS oe_preenchimento_curador ON public.oe_preenchimento;
  CREATE POLICY oe_preenchimento_curador ON public.oe_preenchimento FOR ALL TO authenticated
    USING (public.oe_is_curador()) WITH CHECK (public.oe_is_curador());
  REVOKE ALL ON public.oe_preenchimento FROM PUBLIC, anon;
  GRANT SELECT, INSERT, UPDATE, DELETE ON public.oe_preenchimento TO authenticated, service_role;
END
$mig$;
