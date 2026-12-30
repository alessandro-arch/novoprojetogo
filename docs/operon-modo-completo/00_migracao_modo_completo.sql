-- Modo Completo Operon Fomento - migracao v2 (aprovada pelo dono 30/12/2026)

alter table public.oe_documento
  add column if not exists categoria text,
  add column if not exists termo_original text,
  add column if not exists etapa text,
  add column if not exists ciclo text,
  add column if not exists vinculo_anterior_id uuid references public.oe_documento(id);

alter table public.oe_documento
  drop constraint if exists oe_documento_categoria_check;
alter table public.oe_documento
  add constraint oe_documento_categoria_check
  check (categoria is null or categoria in (
    'edital_original','errata_retificacao_edital','alteracao_anexo_cronograma',
    'prorrogacao_inscricao','prorrogacao_recurso','lista_inscritos_habilitados',
    'resultado','resultado_recursos','retificacao_resultado','convocacao_suplentes',
    'suspensao_cancelamento_revogacao','comunicado_aviso'));

alter table public.oe_evento
  add column if not exists etapa text,
  add column if not exists campo_afetado text;

do $$
declare c record;
begin
  for c in
    select conname from pg_constraint
    where conrelid = 'public.oe_edital'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%situacao%'
  loop
    execute format('alter table public.oe_edital drop constraint %I', c.conname);
  end loop;
end $$;

alter table public.oe_edital
  add constraint oe_edital_situacao_check
  check (situacao in ('aberto', 'em_julgamento', 'encerrado', 'resultado',
                      'revogado', 'concluido', 'suspenso', 'cancelado'));
