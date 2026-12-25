# Publicar a simplificação da curadoria atual

## O que será publicado

Somente a alteração "Carrega propostas vigentes do Hermes na curadoria atual, com essencial primeiro e revisão única". Conferi agora: é a única alteração ainda fora do ar. A apresentação simplificada da contrapartida e a revisão opcional da classificação do valor já estão em produção desde a publicação de hoje, às 04:04 UTC.

## Passos

1. Conferir a varredura de segurança antes de publicar e informar qualquer achado crítico.
2. Publicar o site, sem alterar endereço, visibilidade ou domínio.
3. Aguardar a nova versão chegar a https://projetogo.innovago.app.
4. Validar em produção, no computador e no celular (440 px), com o CNPq 22/2026:
   - as sugestões vigentes do Hermes carregam sozinhas nos campos vazios, marcadas como não revisadas;
   - nenhum JSON bruto nem registro superado aparece;
   - abrir o edital não grava, não aprova e não aciona a IA.
5. Conferir no banco, somente por leitura, que nenhum edital mudou de situação com a publicação.
6. Registrar a etapa como encerrada.

## O que não muda

- Schema, permissões e dados existentes.
- Fases A, B e C: nenhum SQL executado, nenhuma decisão estruturada gravada.
- Nenhum edital é publicado automaticamente.
- Nenhuma nova alteração de interface.

## Limite da validação

A conferência em produção usa sessão de curador simulada com gravações bloqueadas, como nas validações anteriores; não uso a sua conta. A confirmação com a sua conta fica com você.

## Depois desta etapa

Os textos cortados (objetivo, público elegível e contrapartida do CNPq 22/2026, entre outros) continuam sem carregar até o Hermes corrigir a origem. Quando ele regravar as propostas completas, elas passam a carregar sem nova mudança na interface.

## Detalhes técnicos

- Versão no ar: `8577171`. Versão a publicar: `7196f22`.
- Arquivos da diferença: `EditalCuradoriaDetail.tsx`, `operon-curadoria-revisao.ts`, testes e fixture, `roadmap.md`, `src/lib/AGENTS.md`.
- Validação com Playwright no domínio de produção, interceptando sessão e bloqueando escritas.
