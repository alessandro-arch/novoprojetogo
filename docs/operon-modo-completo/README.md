# Operon Fomento — Modo Completo (30/12/2026)

Artefatos da implantação do Modo Completo de coleta (aplicados no CX43 e no Supabase do ProjetoGO).

## Banco (Supabase) — aplicado
`00_migracao_modo_completo.sql`
- `oe_documento`: novas colunas `categoria` (check das 12 categorias), `termo_original`, `etapa`, `ciclo`, `vinculo_anterior_id`.
- `oe_evento`: `etapa`, `campo_afetado`; índice único `oe_evento_edital_chave_dedup_uq (edital_id, chave_dedup)`.
- `oe_edital.situacao`: passa a aceitar `aberto, em_julgamento, encerrado, resultado, revogado, concluido, suspenso, cancelado`.

## Scripts (no CX43, `/home/hermes/operon/`)
- `taxonomia.py` — 12 categorias do Modo Completo, sinônimos e `termo_original`; `classificar(texto) -> (categoria, termo_original)`.
- `capes_documentos.py` — lê `capes_programas.json` + `capes_vigentes.json`, filtra documentos reais da CAPES, classifica e vincula ao edital.
- `capes_gravar.py` — grava os documentos da CAPES em `oe_documento` (dedup por URL no edital). Linha de base sem eventos.
- `sanear_categorias.py` — preenche `categoria`/`termo_original` nos documentos existentes (`--todos` ou só abertos).
- `sanear_extrair.py` — extração DeepSeek (com `trecho_origem` verificado) para `objetivo`, `quem_pode`, `contrapartida`, `resumo_tldr`; grava em `oe_extracao` status `pendente`.
- `expirar_vencidos.py` — edital `aberto` com todos os prazos vencidos há mais de 1 dia vira `encerrado` + evento `status_mudou` (ligado ao `tick_diario.sh`).
- `coleta_horizon.py` — coleta da Chamada Horizon Europe da FAPES (página de chamadas internacionais): classifica os 5 PDFs e cria rodada em fluxo contínuo (31/12/2027).
- `ler_caixa_operon.py` — leitor IMAP da caixa `innovago.tech@gmail.com` (só mensagens "Operon Fomento"); triagem CANCELAMENTO/DUVIDA/RESPOSTA; cron `*/30 11-23 * * 1-5` (UTC), entrega no Telegram.

## E-mail
- Remetente: `Operon Fomento <innovago.tech@gmail.com>` (Gmail SMTP 587 STARTTLS, senha de app), Reply-To `innovago.tech@gmail.com`, Resend como reserva.
- Assinatura Innovago em HTML nos dois tipos de e-mail (resumo diário e edital novo).

## Resultados (aplicado em 30/12/2026)
- CAPES: 101 documento(s) novos com categoria (edital 30, anexo 28, adendo 18, resultado_preliminar 13, resultado_final 5, retificacao 4, outro 3).
- Saneamento: +334 categorias (640/722 documentos com categoria); 62 campos extraídos (trecho verificado); contrapartida dos 4 CAPES ("sem contrapartida financeira — apoio institucional") e 3 FINEP (obrigatória, com percentuais).
- 36 editais abertos vencidos (descartados) passaram a `encerrado`; 1 índex único de dedup criado.
- CONFAP removido (20 editais, 46 documentos, 99 extrações, etc.) a pedido do dono.
