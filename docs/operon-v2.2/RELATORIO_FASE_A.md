# Operon Editais · Contrato v2.2 · Relatório da fase A (versão definitiva, para aprovação)

Data: 24/12/2026. Nada foi executado em produção, nada foi publicado e nenhuma aprovação de
teste foi gravada. O banco real foi consultado só para leitura.

## Resumo

- A fase A é aditiva, roda em uma única transação e pode ser reaplicada e revertida.
- Ela não muda nenhuma linha existente. Provado em banco isolado com a cópia exata das 22
  propostas de elegibilidade e das 14 contrapartidas estruturadas reais (mesma impressão digital
  da produção) antes da migração, depois dela, depois de reaplicar e depois de reverter.
- Novidade desta versão: a decisão do curador passa a ser gravada por uma função do banco que
  grava classificação, evidências, revisão da proposta e registro da decisão de uma vez só.
- Resultado dos testes isolados: fase A sozinha, **61 de 61** testes e **17 de 17**
  etapas; pacote completo (A, B e C), **111 de 111** testes e **16 de 16** etapas.
- As suas aprovações de teste na prévia não foram gravadas. Conferido agora na produção: as 22
  propostas de elegibilidade e as 14 contrapartidas estruturadas continuam pendentes, sem revisor.

## Arquivos e ordem de execução

| Arquivo | O que é | Altera o banco? |
|---|---|---|
| `conferencia_preservacao.sql` | Contagens e impressões digitais, para rodar antes e depois | Não |
| `backup_pre_fase_a.sql` | Cópia de seis tabelas para um schema fechado (opcional, recomendada) | Só cria a cópia |
| `migracao_v2_2_fase_a.sql` | A fase A | Sim, aditiva |
| `reverter_v2_2.sql` | Desfaz a fase A (e B e C, se um dia forem aplicadas) | Sim, com backup |
| `migracao_v2_2_fase_b_...sql`, `..._fase_c_...sql` | Fases seguintes, **não executar agora** | |
| `testes/` | Banco isolado: `rodar_fase_a.sh` e `rodar_testes.sh` | Não toca produção |

Todos os arquivos SQL de produção são para o SQL Editor, executados por você. Não há esquema
concorrente: os nomes do contrato não mudaram e tudo fica no schema `public`, nas tabelas `oe_*`.

## 1. O que a fase A cria

- `oe_elegibilidade` (edital, tipo, papel, natureza), `oe_elegibilidade_evidencia` (várias por
  classificação) e `oe_elegibilidade_historico` (só inserção, preenchido pelo banco).
- **Novo:** `oe_elegibilidade_decisao` (uma decisão por proposta, só inserção) e a função
  `oe_eleg_decidir(proposta, decisão, classificação, evidências, motivo)`.
- **Novo:** "análise pendente" não pode ser confirmada, por nenhum caminho.
- Em `oe_rodada`: sete colunas novas, todas vazias nas 139 rodadas existentes.
- Em `oe_edital`: o vocabulário de `restricao_ies` passa a aceitar `pendente_conflito`, mantendo
  os cinco valores atuais.
- Não cria trigger em `oe_extracao`, `oe_edital`, `oe_documento` nem `oe_evento`.

## 2. Preservação dos dados

Estado real lido em 24/12/2026, 22:59 UTC (somente leitura):

| Conjunto | Linhas | Situação |
|---|---|---|
| Propostas de elegibilidade (`elegibilidade_participante`) | 22, em 7 editais | todas pendentes, sem revisor |
| Contrapartidas estruturadas vigentes | 7 | pendentes |
| Contrapartidas estruturadas superadas | 7 | pendentes, só histórico |
| Contrapartidas legadas (`contrapartida`) | 57 | 49 pendentes, 4 aprovadas, 4 editadas |
| `oe_extracao` inteira | 614 | |
| Editais 158 (10 publicados), rodadas 139, documentos 610, eventos 242, seguidores 6 | | |

Como foi demonstrado no banco isolado:

- As 22 + 14 propostas reais foram carregadas com os mesmos ids, textos e datas. A impressão
  digital calculada no banco isolado é igual à da produção (`f6610334...` e `f0806a7f...`), ou
  seja, o teste trabalhou sobre uma cópia fiel (teste PR4).
- A impressão digital de `oe_extracao`, `oe_edital`, `oe_rodada`, `oe_documento`, `oe_evento` e
  seguidores é idêntica: antes da fase A, depois dela, depois de reaplicar, depois de todos os
  testes, depois de reverter e depois de migrar de novo (PR5, PR7, RA2 e três etapas de ambiente).
- Contagens 22, 7 + 7 e 57 (49/4/4) conferidas depois da migração (PR1, PR2, PR3).

Limite: os 57 registros legados do banco isolado são sintéticos, com a mesma distribuição de
situação. Os reais não foram copiados. Na produção, a prova é o `conferencia_preservacao.sql`,
que já traz os valores de referência de hoje no cabeçalho.

## 3. Permissões efetivas

Em vigor logo depois da fase A (testadas):

| Regra | Teste |
|---|---|
| Só curador autenticado decide proposta; usuário comum, visitante e a chave do coletor são recusados | PM1, PM2, PM3 |
| Usuário comum não vê propostas do coletor, rascunhos, decisões nem histórico; vê só classificação confirmada de edital publicado | PM4, PM7 |
| Usuário comum não altera proposta nem cria classificação | PM5, PM6 |
| O coletor não confirma classificação, mesmo informando o usuário de um curador | PM8 |
| O coletor não altera classificação confirmada, não apaga classificação nem evidência, não escreve em decisão nem em histórico | PM9 a PM13 |
| Quem confirmou e quando é carimbado pelo banco, nunca informado por quem grava | AT1, AT2 |

**Dependem da fase C e da troca da credencial atual do Hermes** (hoje ele usa a chave
`service_role`, que ignora as regras de acesso por linha). Os testes LACUNA-C1 e LACUNA-C2
registram que, só com a fase A, o coletor ainda consegue:

- marcar uma proposta de `oe_extracao` como aprovada, editada ou descartada (isso não cria
  classificação confirmada nem registro de decisão, que continuam exigindo curador);
- alterar campos curados de `oe_edital` (objetivo, resumo, restrição, situação de publicação);
- trocar um valor já confirmado e apagar linhas das tabelas antigas.

Esses pontos só fecham com a fase C aplicada **e** o Hermes usando uma credencial própria do
papel `operon_coletor`. Criar o papel sem trocar a credencial não muda nada.

Depende da fase B: o bloqueio de publicação com pendência no banco. Hoje é só regra de tela.

## 4. Gravação atômica, validação, histórico e autoria

`oe_eleg_decidir` faz, em uma transação: lê e trava a proposta pendente, grava a classificação
como confirmada, grava todas as evidências, valida, marca a proposta como aprovada, editada ou
descartada e insere o registro da decisão com o retrato da proposta original. Se qualquer passo
falha, nada fica gravado (AT3: a segunda evidência é inválida e nem a classificação, nem a
primeira evidência, nem a revisão permanecem).

Validações no banco, não só na tela: evidência obrigatória para estado afirmativo (AT4, AT22);
papel não confirmado e análise pendente não entram na matriz (AT5, AT6, AT7, AT21); "outra"
exige identificação (AT8, AT9); ICT privada com fins lucrativos recusada com a citação da lei
(AT10); natureza não informada com estado conclusivo recusada (AT11); documento de outro edital
recusado (AT16); uma proposta é decidida uma única vez (AT12); rejeição e correção exigem
motivo (AT13, AT14); a chave já confirmada não recebe segunda classificação (AT17).

Histórico e autoria: `oe_elegibilidade_historico` guarda cada criação e alteração com quem
executou e quem aprovou (AT1, AT23); `oe_elegibilidade_decisao` guarda quem decidiu, quando, o
motivo e a proposta como estava; ninguém altera, apaga ou fabrica esse registro (AT18 a AT20).
A proposta original em `oe_extracao` nunca é reescrita (AT1, AT14).

## 5. Testes em banco isolado

PostgreSQL 17.12 local e descartável, com espelho das definições reais das tabelas `oe_*`.
Comandos: `nix shell nixpkgs#postgresql_17 -c ./testes/rodar_fase_a.sh` e `./testes/rodar_testes.sh`.

| Prova | Resultado |
|---|---|
| Migração (fase A sozinha) | ok |
| Reaplicação | ok, dados idênticos |
| Reversão, e reversão repetida | ok, dados idênticos, backup guardado e inacessível (RA1 a RA5) |
| Migrar de novo depois de reverter | ok |
| Permissões | PM1 a PM13 |
| Fase A sozinha | **61 de 61** testes, **17 de 17** etapas |
| Pacote completo A + B + C (regressão) | **111 de 111** testes, **16 de 16** etapas |

A saída completa está em `resultado-testes-fase-a.txt`.

Diferenças em relação à produção:

1. O espelho é uma reconstrução das definições lidas do banco real, não uma cópia do banco.
   Produção: PostgreSQL 17.6, 158 editais. Isolado: 17.12, 61 editais.
2. Os 57 registros legados são sintéticos (item 2).
3. Não há camada de API nem sessão real: os papéis `anon`, `authenticated` e `service_role`
   foram simulados no banco. O acesso pelo portal com a sua conta não foi testado.
4. Não houve coleta do Hermes em paralelo. Na produção, se uma coleta segurar `oe_edital` ou
   `oe_rodada` por mais de 5 segundos, a fase A aborta sem aplicar nada e basta rodar de novo.

Riscos residuais:

1. A tela ainda não chama `oe_eleg_decidir`. Depois da fase A é preciso ligar a aba "Propostas
   do Hermes" à função e validar na prévia. Até lá as decisões da tela continuam temporárias.
2. Um curador pode gravar direto nas tabelas, sem a função. Continua validado (carimbo,
   evidência obrigatória, histórico), mas sem o registro que liga a decisão à proposta.
3. Contrapartida: a fase A não cria estrutura publicada para contrapartida. As 7 vigentes e as 7
   superadas ficam como propostas. Persistir a revisão delas é uma decisão sua (ver pendências).
4. Território vem do Hermes como texto livre ("Todo Brasil"). A convenção para filtro por UF
   ainda não foi fechada com ele.
5. Edital que tiver classificação ou decisão não pode mais ser excluído (proteção contra perda
   de evidência). O Hermes precisa confirmar que não exclui editais.
6. Só existe uma classificação por edital, tipo, papel e natureza. As 22 propostas reais têm 22
   chaves distintas, mas dois participantes "outra" com o mesmo papel e natureza no mesmo edital
   colidiriam.

## 6. Hermes durante a transição

- Nenhum trigger novo nas tabelas em que o Hermes grava propostas, documentos e eventos (N4).
- Com a chave atual, ele continua criando edital, rodada, documento, evento e proposta, e
  atualizando proposta pendente e o estado da fonte (H1). Continua também depois de uma
  reversão (RA7).
- As tabelas novas são opcionais para ele: pode propor classificação com evidência, nunca
  confirmar (H2, PM8).
- A fase A **não** ativa o bloqueio de publicação: função e trigger da fase B não existem e a
  curadoria publica como hoje (N1, N2).
- A fase A **não** muda a credencial: o papel `operon_coletor` não é criado (N3).
- Único efeito possível: a janela de alguns segundos em que a migração altera `oe_edital` e
  `oe_rodada`. Recomendo rodar fora do horário de coleta.

## 7. Implantação, aceitação, backup e reversão

Sequência:

1. Escolher um horário sem coleta do Hermes.
2. Rodar `conferencia_preservacao.sql` e guardar o resultado.
3. Conferir no painel do banco que existe backup recente da plataforma (não consegui verificar
   daqui qual é a retenção do seu plano) e rodar `backup_pre_fase_a.sql`.
4. Rodar `migracao_v2_2_fase_a.sql`. É uma transação: qualquer erro desfaz tudo.
5. Rodar `conferencia_preservacao.sql` de novo e comparar.
6. Me avisar. Eu confiro por leitura, ligo a aba à função, testo e deixo na prévia para você
   validar antes de publicar.
7. Fase B só depois das telas novas publicadas. Fase C só depois da sua decisão e da nova
   credencial do Hermes.

Critérios de aceitação da fase A em produção:

- A migração termina sem erro e a conferência final lista 4 tabelas `oe_elegibilidade*`, as 7
  colunas de `oe_rodada`, RLS ligado nas 4 e "anon nao executa" para `oe_eleg_decidir`.
- Blocos "1 impressao" e "2 contagem" idênticos antes e depois (salvo coleta no intervalo).
- 22 propostas de elegibilidade pendentes, 7 + 7 contrapartidas estruturadas, 57 legadas.
- Bloco "4 nao ativado": fase B `false`, fase C `false`.
- As 4 tabelas novas vazias.
- O portal e o Hermes seguem funcionando na coleta seguinte.

Reversão: rodar `reverter_v2_2.sql`. Ele copia as tabelas novas para `oe_backup_v2_2` (schema
fechado, um conjunto por execução), remove o que a fase A criou e devolve o vocabulário de
`restricao_ies`, sem tocar em linha existente. Ele para sozinho, sem alterar nada, se já houver
etapas gravadas em `oe_rodada`, porque o destino delas é decisão humana. Propostas já decididas
pela curadoria continuam aprovadas, editadas ou descartadas (RA6). Para devolvê-las a pendente,
por decisão sua, troque `<carimbo>` pelo nome da tabela de backup:

```sql
update public.oe_extracao e
   set status = 'pendente', revisado_por = null, revisado_em = null
  from oe_backup_v2_2.oe_elegibilidade_decisao_<carimbo> d
 where d.extracao_id = e.id;
```

Depois da reversão a fase A pode ser aplicada de novo. O backup não é restaurado sozinho.

## Pendências que dependem de você ou do Hermes

1. Aprovar a execução da fase A.
2. Decidir como persistir a revisão das contrapartidas estruturadas: usar a revisão que já
   existe em `oe_extracao` (aprovado, editado, descartado) ou definir uma estrutura no contrato.
3. Hermes: confirmar que não exclui editais, a convenção de território e o tratamento de dois
   participantes "outra" no mesmo edital.
4. Fase C: lista de tabelas e colunas que o coletor grava e a emissão da nova credencial.
