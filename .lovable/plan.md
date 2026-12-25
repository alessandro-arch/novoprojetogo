# Curadoria em bloco na tela atual (/editais/curadoria)

## O que o banco mostra hoje (leitura de 25/12/2026, sem escrita)

36 rascunhos, pela situação gravada:

| Grupo | Qtde | Fontes |
|---|---|---|
| Abertos | 23 | CAPES 9, CNPq 4, FAPES 4, Finep 4, CONFAP 2 |
| Em julgamento | 7 | FAPES 7 |
| Encerrados | 6 | CONFAP 6 |

Três pontos que mudam o desenho dos lotes:

1. **Os 6 "encerrados" da CONFAP não estão comprovadamente encerrados.** Todos têm ao menos uma rodada com prazo futuro (de 16/02/2027 a 13/12/2028). A regra de vigência já usada pela tela os trata como abertos. Eles entram em "Pendências críticas" (conflito de prazo), não no lote de arquivamento automático; o arquivamento só ocorre por decisão sua, item a item ou selecionando o grupo.
2. **Há seis prováveis duplicidades FAPES × CONFAP**: FOREST 2026 (FAPES aberto × CONFAP 119), Horizon Europe (FAPES × CONFAP 49, ambos abertos), Economia Azul (FAPES aberto × CONFAP 118), Water4All (FAPES em julgamento × CONFAP 116), Biodiversa+ (FAPES em julgamento × CONFAP 117) e Matérias-Primas (FAPES já publicado × CONFAP 112). Em quatro delas as duas fontes divergem na situação.
3. **O arquivamento existente é o status "descartado"** com data e motivo gravados automaticamente; o banco só aceita quatro motivos, então o lote usa o motivo "curador". Nenhum registro é excluído e o desarquivamento continua possível.

Dos 23 abertos, 8 não têm rodada registrada (CAPES 5, FAPES 3) e nenhum tem valor confirmado. Todos têm propostas pendentes do Hermes para TL;DR, público elegível, requisitos, restrição para IES e abrangência; faltam proposta de recursos em 1 da Finep e de prazo em 1 da FAPES.

## O que será entregue

### 1. Fila organizada por situação vigente
Acima da lista atual (mesma página, sem tela paralela), quatro grupos com contagem, aplicados aos rascunhos e em revisão:

- **Abertos prontos**: situação vigente aberta, sem divergência crítica e sem duplicidade pendente.
- **Em julgamento**: lista de acompanhamento de resultados, sem prazo de inscrição.
- **Encerrados**: situação vigente encerrada sem conflito com as rodadas.
- **Pendências críticas**: divergência de elegibilidade, prazo, abrangência ou valor; conflito entre situação gravada e rodadas; duplicidade ainda não decidida.

A classificação usa a mesma regra de vigência da tela (rodadas primeiro, situação gravada depois), não a contagem de campos. As abas de status, os filtros e a ficha individual continuam como estão. Publicados não entram em nenhum lote.

### 2. Revisão e publicação em bloco dos abertos
- Caixa de seleção em cada edital do grupo e "Selecionar todos os prontos".
- "Revisar lote" abre a prévia: uma síntese por ficha (TL;DR, público elegível, restrição para IES, prazo, abrangência, recursos/valor), indicando em cada item se é conteúdo já curado ou sugestão do Hermes.
- Só aparecem destacadas as divergências críticas de elegibilidade, prazo, abrangência e valores. Ficha com divergência crítica sai do lote e vai para a revisão individual.
- Campos já curados nunca são substituídos; as sugestões entram apenas em campos vazios, pelas mesmas regras da ficha (vigentes, legíveis, completas; nada superado, inválido, conflitante ou em JSON).
- Cada ficha pode ser retirada do lote ou aberta para ajuste antes da confirmação.
- A confirmação final lista quantos editais serão publicados e exige ação explícita; nada é publicado ao abrir a prévia.

### 3. Lacunas com tratamento explícito, sem bloquear
- Recursos não declarados: a ficha sai com "Recursos não declarados no edital"; valor permanece sem classificação inventada.
- Contrapartida desconhecida: segue a regra pública já em vigor ("Consulte as exigências de contrapartida no edital oficial").
- Sem rodada registrada: só entra no lote como "fluxo contínuo" quando o Hermes trouxer evidência literal disso; sem evidência, a ficha mostra "Prazo ainda não divulgado" e exige a confirmação específica de publicação sem datas, marcada por edital dentro do lote.
- Valores: a publicação em bloco não confirma valor nenhum. Quem tem valor proposto continua precisando da confirmação individual com observação na ficha; sem ela, o valor sai como não confirmado.

### 4. Encerrados e em julgamento
- Encerrados: seleção múltipla e "Arquivar selecionados", com confirmação que lista os itens. Usa o arquivamento existente; nada é excluído.
- Em julgamento: grupo próprio, com a mesma síntese e publicação em bloco destinada ao acompanhamento de resultados, sem prazo de inscrição.

### 5. Duplicidades FAPES × CONFAP
- Painel "Possíveis duplicidades" com os pares lado a lado (título, situação, prazo, documentos de cada fonte).
- Decisão humana por par: qual registro fica como oportunidade publicada. O outro sai de todos os lotes de publicação; seus documentos continuam consultáveis.
- Enquanto um par estiver sem decisão, nenhum dos dois pode ser publicado em bloco. Par cujo equivalente já está publicado (Matérias-Primas) bloqueia a publicação do rascunho.
- A decisão vale na sessão de trabalho; não é gravada nesta etapa, pois não há onde registrá-la sem mudança de schema.

### 6. Prévia real e validação
- Prévia dos lotes calculada sobre os 36 rascunhos reais, com a lista exata de cada grupo, as divergências e as duplicidades.
- Fluxo completo validado no computador e no celular com gravações bloqueadas: seleção, síntese, exceções, confirmação, arquivamento e duplicidades.
- Entrega: a interface pronta e o resultado da validação. Nenhuma publicação, arquivamento, notificação ou migração; a versão no ar só muda com sua autorização.

## Detalhes técnicos

- `src/lib/operon-curadoria-lote.ts` (novo): funções puras `grupoDaFila` (usa `situacaoEdital`), `sinteseDoLote` (sobre `revisaoDaCuradoria`/`separarVigentes`/`avaliar`), `divergenciasCriticas`, `paresDuplicados` (título normalizado e nome do programa entre fontes `fapes` e `confap`) e `payloadDoLote`.
- `src/components/operon/CuradoriaLote.tsx` (novo), montado dentro de `CuradoriaPage.tsx`; a ficha individual não muda.
- Escrita do lote reutiliza o caminho individual: `transicaoCuradoria("publicar")`, `confirmacaoAoPublicar` (valor nunca confirmado em lote) e a marcação das propostas textuais como revisadas, um edital por vez, com resumo de sucessos e falhas. Arquivamento: `transicaoCuradoria("descartar")`.
- Sem persistir matriz de participantes, contrapartida estruturada ou datas de rodada (fases A/B/C intocadas). Sem schema, políticas ou funções novas. Bloqueado durante "Ver como".
- Consulta única das extrações dos editais selecionados (em blocos, respeitando o limite de 1000 linhas).
- Testes: regras do lote com cópia atual dos 36 rascunhos (grupos, exclusão de superadas, preservação de curados, lacunas, duplicidades, valor não confirmado, publicado nunca reaberto) e tela com escritas interceptadas.

## Pontos que dependem de você
- Os avisos a seguidores são enviados pelo Hermes, fora do portal; não verifiquei se a publicação em bloco dispara envios do lado dele.
- A lista de pares duplicados vem da semelhança dos títulos; a confirmação de cada par é sua.
