# Operon Editais · Contrato v2.2 · Diagnóstico e revisão conjunta do SQL

> **Revisão final da fase A (pedido de 24/12/2026):** ver `RELATORIO_FASE_A.md` e
> `ORDEM_IMPLANTACAO_FASE_A.md`. O registro único `oe_proposta_decisao` atende elegibilidade
> e contrapartida; a revisão fecha atalhos de API, protege evidências confirmadas e território
> desconhecido e exige backup conferido. As seções seguintes registram revisões anteriores;
> prevalecem os arquivos SQL e o relatório finais. Nenhuma fase foi executada em produção.

## 0. Correção jurídica da v2.2 (24/12/2026)

Este pacote substitui o da v2.1 (revisão 3). Os arquivos foram renomeados para `v2_2`; o conteúdo
das seções 1 a 7 continua valendo, com os acréscimos abaixo, marcados no SQL com `[V2.2-nn]`.
**Nada foi executado em produção, nenhuma ficha curada foi alterada e nada foi publicado.**

Base: Lei nº 10.973/2004, art. 2º, V, e Decreto nº 9.283/2018, art. 2º, IV e V. ICT é entidade pública ou privada **sem** fins lucrativos.
Não existe ICT privada com fins lucrativos.

| Regra | Banco (fase A) | Telas e filtros |
|---|---|---|
| IES admite as três naturezas | sem mudança | filtro oferece as três |
| ICT só pública ou privada sem fins lucrativos | `[V2.2-01]` trigger com mensagem clara e check `oe_elegibilidade_ict_natureza_ok`; vale para curadoria, agente, coletor e manutenção, em qualquer estado, inclusive `proibido` | filtro de ICT não oferece "com fins lucrativos"; pela URL, a combinação devolve aviso e nenhuma chamada |
| ICT de natureza desconhecida é pendência | `[V2.2-02]` fica como proposta e não pode ser confirmada; a fase B nomeia a pendência e bloqueia a publicação | aviso na matriz, botão de confirmar desligado, não conta como elegível |
| Empresa é privada com fins lucrativos por padrão | `[V2.2-03]` outra natureza só é confirmada com evidência expressa | filtro de empresa só oferece o padrão; a curadoria vê o alerta |
| Tipo, natureza e papel independentes | chave única já era edital × tipo × papel × natureza | a resposta a um perfil só usa linhas do mesmo tipo: empresa aceita não autoriza IES; regra de empresa não gera aviso de restrição para IES |
| Nomenclatura ambígua ou estrangeira | propor ICT com `natureza = nao_informado` e juntar o trecho original; evidência não se apaga | o trecho original aparece ao lado do alerta, para a revisão humana |

A combinação inválida nunca é mostrada como categoria nem como "proibido pelo edital". Se um
registro assim chegar por outro caminho, a tela o mostra como "Registro a reclassificar", com a
evidência original, e ele não sustenta nenhuma resposta ao público.

Dados de exemplo ajustados: a linha "ICT privada com fins lucrativos, proibido" do exemplo CAPES foi
retirada (a vedação a instituições com fins lucrativos passou a ser das IES, que é o que ela é); a ICT
do exemplo CONFAP, descrita em inglês como "entities", virou proposta de natureza não definida; a ICT
do exemplo CNPq foi desdobrada em pública e privada sem fins lucrativos.

Testes desta entrega, em PostgreSQL isolado e descartável: **103 de 103 testes de comportamento e
16 de 16 etapas de ambiente** (eram 86), incluindo: ICT com fins lucrativos rejeitada para curadora,
`service_role`, coletor e `postgres`, também como `proibido` e com o trigger desligado; mensagem
citando a lei; ICT de natureza desconhecida aceita como proposta com o trecho original e recusada na
confirmação; IES sem fins permitida e com fins proibida no mesmo edital e papel; chamada empresarial
confirmada sem nenhuma linha de IES; empresa pública só confirmada com evidência. Nas telas, 25 testes.

## 0.1 Conferência com o contrato v2.2, o changelog e o prompt ajustado (recebidos em 24/12/2026)

Os três documentos foram lidos na íntegra e comparados com este pacote. Uma lacuna foi encontrada e
corrigida, marcada no SQL com `[V2.2-05]`: **o estado `incompativel_juridicamente` não existia** no
esquema proposto nem nas telas, porque o prompt corretivo anterior não o mencionava.

| Item do contrato v2.2 | Situação | Onde |
|---|---|---|
| 2.3.1 e 9.2: `ict` × `privada_com_fins_lucrativos` rejeitada pelo banco | já estava | check `oe_elegibilidade_ict_natureza_ok` e trigger; testes V2 (7 casos) |
| T1-neg: rejeitada em qualquer estado, mensagem cita a lei; `empresa` × com fins aceita | já estava | V2, V4 |
| 3.2 e 9.2: estado `incompativel_juridicamente` | **acrescentado agora** | check de `estado`; sem forma de participação; exige evidência; testes I1 a I7 |
| 3.1.2 e critério 9c: incompatibilidade aparece diferente de proibição | **acrescentado agora** | selo, cor, ícone e texto próprios na matriz, no cartão e na ficha pública |
| T1-incomp: CNPq 27 incompatível, CAPES 11 proibido, nunca o mesmo estado | **acrescentado agora** | banco: I1 · telas: teste 1c, com o exemplo CNPq 27/2026 |
| Critério 9 e T1: IES com e sem fins lucrativos lado a lado | já estava | T1 · teste 1; o trecho do exemplo CAPES passou a ser o texto decisivo do changelog |
| CNPq 35 e 40: alternativas, `sem_restricao` | já estava | exemplo CNPq 40 |
| Nomenclatura ambígua vai para revisão humana com o texto original | já estava | V3 |
| Demais critérios (2 a 8, 10 a 14) e testes T2 a T5 | já estavam | seção 5 do histórico abaixo |

**Resultado desta conferência: 111 de 111 testes de comportamento e 16 de 16 etapas de ambiente**
no PostgreSQL isolado (eram 103), e 27 testes das telas (eram 25).

Pontos que continuam abertos, por dependerem de decisão ou da execução da migração:

1. **Proposta `incompativel_juridicamente` em `restricao_ies_sugerida`.** O coletor já gravou uma
   (CNPq 27/2026), mas o campo publicado `restricao_ies` não tem esse valor (contrato 3.5) e o check
   de produção o rejeitaria. Nesta prévia a sugestão não pode ser aceita como está: a incompatibilidade
   é registrada na matriz e a curadoria escolhe o resumo publicado em "Editar". Falta decidir se o
   vocabulário publicado ganha esse valor ou se o resumo fica como `outra`.
2. **Propostas `base_legal_ict`** (7 em `oe_extracao`): são evidência de apoio. A prévia ainda não as
   lista; a base legal aparece no texto do estado.
3. **Telas reais.** Curadoria e portal em produção seguem como estão. Só podem ler as tabelas novas
   depois que a fase A for executada, com aprovação.
4. **Nomes de arquivo.** O prompt cita `migracao_v2_1.sql`; neste pacote o script equivalente,
   corrigido, é `migracao_v2_2_fase_a.sql`. Nenhuma coluna foi renomeada.

---

# Histórico: diagnóstico da v2.1 (revisão 3)

24/12/2026. ProjetoGO (Lovable), sobre os arquivos do Hermes: `migracao_v2_1.sql` (revisão 2),
`reverter_v2_1.sql`, `CONTRATO_DADOS.md` v2.1, `CHANGELOG_SQL_v2.md` e `PROMPT_LOVABLE_v2.md`.

**Nada foi executado em produção.** O banco real foi apenas lido, para conferir o esquema atual.
Nenhuma ficha, rodada, documento ou seguidor foi alterado. As telas novas existem só como prévia,
com dados de exemplo. **O esquema v2.1 continua não existindo em produção: ele depende da execução
manual destes arquivos, com aprovação de Alessandro.**

## 1. O que foi entregue

| Arquivo | Para quê |
|---|---|
| `migracao_v2_2_fase_a.sql` | FASE A. Esquema, validações, RLS e privilégios. Substitui a revisão 2. |
| `migracao_v2_2_fase_b_bloqueio_publicacao.sql` | FASE B. Bloqueio de publicação no banco. Só depois das telas novas no ar. |
| `migracao_v2_2_fase_c_coletor.sql` | FASE C. Papel de menor privilégio do coletor. Decisão humana (pendência 2 do changelog). |
| `reverter_v2_2.sql` | Desfaz A, B e C sem perda. Substitui a reversão da revisão 2. |
| `testes/` | Espelho do banco real, arnês, 103 testes e prova dos defeitos da revisão 2. |

Nenhuma tabela ou coluna do contrato foi renomeada. Os ajustes estão marcados no SQL com `[REV3-nn]`.

## 2. Como o banco real está hoje (lido em 24/12/2026)

- PostgreSQL **17.6**. Os testes do Hermes rodaram no 18.7; os desta revisão rodaram no **17.12**.
- `oe_edital.restricao_ies` aceita **cinco** valores, não quatro: `sem_restricao`,
  `exclui_privadas_com_fins_lucrativos`, **`somente_publicas`**, `outra`, `nao_informado`.
  O contrato (3.5) e os SQLs da revisão 2 não conhecem `somente_publicas`, que a tela de curadoria oferece.
- Todas as tabelas `oe_*` têm RLS. A escrita é de quem passa em `oe_is_curador()`; a leitura
  pública depende de `status_curadoria = 'publicado'`. Não há papel próprio do ProjetoGO: os papéis
  são `anon`, `authenticated` e `service_role` (resposta à pendência 3 do changelog). O papel
  `operon_coletor` ainda não existe.
- Os privilégios padrão deste banco dão **tudo** a `anon`, `authenticated` e `service_role` em
  qualquer tabela nova do schema `public`, inclusive DELETE e TRUNCATE.
- `oe_rodada`: 139 linhas em 122 editais, `ordem` obrigatória e única por edital. 73 rodadas têm
  prazo às 23:59 de Brasília.
- `oe_extracao`: 33 `restricao_ies_sugerida` e 19 `hora_limite_sugerida` pendentes. `trecho_origem`
  tem limite de 200 caracteres no banco. `oe_documento.versao` é inteiro; `oe_extracao.pagina` também.

## 3. Defeitos da revisão 2, com prova e correção

Todos reproduzidos em banco isolado com `testes/04_prova_defeitos_rev2.sql`.

| # | Gravidade | Defeito | Correção na revisão 3 |
|---|---|---|---|
| 1 | Crítica | As políticas de INSERT e UPDATE eram `to authenticated with check (true)`. **Qualquer pessoa com conta** criava classificação e gravava `status = confirmado` em nome de outra pessoa. | Escrita só para `oe_is_curador()`. O banco carimba `confirmado_por` com o usuário autenticado; o valor enviado é ignorado. |
| 2 | Alta | Leitura `using (true)`: qualquer usuário lia classificações de editais ainda não publicados. | Leitura pública só de linha confirmada em edital publicado. |
| 3 | Alta | `service_role` (chave atual do Hermes) podia confirmar, alterar linha confirmada e apagar evidência. RLS não segura essa chave. | Trigger: confirmar exige curador humano autenticado; linha confirmada só muda pela curadoria. DELETE e TRUNCATE revogados também de `service_role`. |
| 4 | Alta | O papel `operon_coletor` **não conseguiria gravar nada** em produção: as tabelas têm RLS e o papel não tinha política. O teste T5 passou porque o banco de teste não tinha as políticas reais. | FASE C cria políticas próprias do papel e `grant operon_coletor to authenticator`. |
| 5 | Alta | `grant select on all tables in schema public` dava ao coletor leitura concedida em perfis, alunos, auditoria e dados bancários. | Leitura só nas tabelas `oe_*` que a coleta usa. |
| 6 | Alta | Privilégio por coluna não impedia o coletor de: criar ficha já publicada, aprovar a própria proposta em `oe_extracao`, mudar o estado de uma classificação confirmada e trocar um valor já confirmado. | Políticas com condição e triggers fecham os quatro caminhos. |
| 7 | Alta | A reversão criava `public.oe_bkp_*` sem RLS: o backup ficaria **legível e gravável por visitante sem login** pela API. | Backup no schema `oe_backup_v2_1`, fora da API, sem privilégios. |
| 8 | Alta | Segunda reversão: `create table if not exists ... as select` não copiava nada e os dados eram derrubados mesmo assim. | Um conjunto de backup por reversão, com data e hora no nome. |
| 9 | Alta | A reversão apagava as colunas novas de `oe_rodada` sem backup, e as linhas de etapa viravam rodadas comuns. | Backup das colunas; a reversão para se houver etapas. |
| 10 | Média | A reversão restaurava um vocabulário fixo sem `somente_publicas`. Hoje nenhuma ficha usa o valor, então a opção sumiria em silêncio. Com uma ficha usando, **a reversão inteira falha**. | Restaura o vocabulário atual menos `pendente_conflito`. |
| 11 | Média | Combinações contraditórias aceitas: `permitido` com forma `proibida`, `proibido` com forma `condicionada`, forma `condicionada` sem condição. | Checks de estado e forma completos. |
| 12 | Média | Evidência vazia (sem documento, sem URL, sem trecho) contava como evidência oficial. A mesma evidência repetida duas vezes sustentava um conflito. Evidência podia apontar documento de outro edital. | Origem e trecho obrigatórios; conflito exige duas origens distintas; documento do mesmo edital. |
| 13 | Média | Etapa sem tipo, etapa de si mesma, etapa apontando outra etapa, prazo `desconhecido` com hora, `confirmado` sem hora e valor negativo eram aceitos. | Checks e trigger em `oe_rodada`. |
| 14 | Baixa | Funções sem `search_path` fixo; faltava índice em `rodada_id`; `updated_at` nunca era atualizado; sem `lock_timeout`. | Corrigidos. |
| 15 | Baixa | O comentário dizia que `oe_elegibilidade_evidencia.trecho` é o resumo de 200 caracteres. O contrato (9.3) pede o trecho integral. | Comentário corrigido; sem limite nessa coluna. O limite de 200 fica só em `oe_extracao.trecho_origem`. |

Acréscimo proposto, aditivo: `oe_elegibilidade_historico`, preenchida só pelo banco, para guardar a
versão anterior e separar quem executou de quem aprovou (contrato 5.5 e 6.2). Sem ela, editar uma
classificação apagaria a versão anterior.

## 4. Pontos que precisam de decisão conjunta com o Hermes

1. **Etapas dentro de `oe_rodada`.** As telas, os indicadores e a API de leitura atuais tratam
   toda linha de `oe_rodada` como rodada de inscrição. Uma etapa de julgamento com data futura faria
   o edital aparecer como aberto. **O Hermes só pode gravar linhas de etapa depois que o ProjetoGO
   publicar a leitura que separa rodada de etapa** (regra pronta: `rodadasDeInscricao`).
2. **Gravação pela API REST.** As validações de evidência rodam no fim de cada transação, e cada
   chamada REST é uma transação. Inserir uma classificação `permitido` numa chamada e a evidência em
   outra **falha na primeira**. Caminho que funciona hoje: criar como `pendente_analise`, inserir as
   evidências, depois atualizar o estado. Alternativa: uma função única de proposta (RPC).
3. **`hora_limite_sugerida` não diz a qual rodada pertence.** Em edital com várias rodadas, a
   curadoria precisa escolher. Sugestão: o coletor informar a ordem da rodada na proposta.
4. **`territorio` é texto livre**, o que impede o filtro nacional. Convenção proposta: vazio ou
   `sem_exigencia` para qualquer UF, `BR` para sede no Brasil, siglas de UF separadas por vírgula.
5. **`valor_reais` em `oe_rodada`** serve a "chamada/proposta" no contrato (9.4), duas coisas
   diferentes. Proposta: a coluna guarda só o valor da rodada; o valor por proposta continua em
   `oe_extracao`. Como não há confirmação nesse nível, ele é mostrado como declarado e não entra em somas.
6. **`data_oficial`** está no SQL e no changelog, mas não na seção 9.4 do contrato congelado.
   O contrato precisa de nova versão para registrar a coluna.
7. **Rejeitar uma classificação proposta.** `oe_elegibilidade.status` só tem `proposto` e
   `confirmado`. Hoje a curadoria só pode editar o estado e confirmar. Se for preciso registrar
   rejeição, o vocabulário precisa de um terceiro valor.
8. **Campos atingidos por retificação.** Não há coluna para isso. A prévia deriva dos dados:
   proposta pendente ligada a um documento do tipo retificação, errata ou adendo. Para funcionar,
   o coletor precisa gravar o `documento_id` da retificação na proposta.
9. **`abrangencia`.** O contrato (5.1) diz que só a coleta escreve. Hoje a curadoria também grava
   a abrangência ao revisar. Uma das duas regras precisa mudar.
10. **Rodadas antigas.** Com a regra "sem hora comprovada, só a data", as 139 rodadas existentes
    passam a mostrar só a data até receberem `prazo_estado = confirmado`.
11. **Tabelas que o coletor grava.** A FASE C cobre `oe_edital`, `oe_rodada`, `oe_documento`,
    `oe_evento`, `oe_extracao`, `oe_coleta`, `oe_snapshot`, `oe_fonte` (estado da coleta) e as duas
    de elegibilidade. `oe_envio` e `oe_destinatario` ficaram de fora e precisam ser confirmadas.

## 5. Ordem de implantação recomendada

1. Aprovar e executar a FASE A no SQL Editor. Só então `pendente_conflito` existe.
2. Publicar o ProjetoGO com a leitura nova (rodada separada de etapa, aviso de regra em esclarecimento).
3. Liberar o Hermes para gravar etapas, classificações e evidências.
4. Trocar a prévia pela tela real de curadoria e publicar.
5. Executar a FASE B. A partir daí o bloqueio de publicação vale no banco.
6. Decidir a FASE C e a emissão do JWT do papel `operon_coletor`.

O que o Hermes passa a encontrar depois da FASE A, ainda com a chave `service_role`: não confirma
classificação, não altera classificação confirmada, não apaga classificação nem evidência; toda
evidência precisa de `documento_id` ou `url` e de `trecho`; estado afirmativo precisa de evidência.

## 6. Testes realmente executados

Banco: PostgreSQL 17.12 isolado e descartável, com um espelho das definições reais das tabelas
`oe_*` (colunas, checks, chaves, RLS, políticas e privilégios padrão). Dados fictícios.
Comando: `nix shell nixpkgs#postgresql_17 -c ./testes/rodar_testes.sh`.

**Resultado: 86 de 86 testes de comportamento e 16 de 16 etapas de ambiente.** Um defeito meu foi
achado e corrigido pelos próprios testes (montagem da lista de pendências na FASE B).

| Teste pedido no prompt | Onde foi provado |
|---|---|
| 1. ICT sem fins permitida e com fins proibida, mesmo edital e papel | banco: T1, T1b · tela: teste 1 |
| 2. Conflito com múltiplas evidências bloqueando a publicação | banco: T2 (3 casos), P1, P2 · tela: teste 2 |
| 3. Rodadas e etapas sem misturar datas | banco: T3 (5 casos), T3b · tela: teste 3 |
| 4. Prazo sem hora ou com conflito de fuso sem horário | banco: T4 (4 casos) · tela: teste 4 e chamada internacional |
| 5. Fonte com chamadas nacionais e regionais | tela: teste 5 |
| 6. Coletor não sobrescreve a curadoria, no banco | banco: A1 a A6 (chave atual) e C1 a C20 (papel novo) |
| 7. Compatibilidade com fichas antigas, seguidores e documentos | banco: T7, T7b, R3 · tela: teste 7 |
| 8. Retificação com histórico e revisão seletiva | banco: S9 · tela: teste 8 e decisões |
| 9. Seguir e deixar de seguir sem duplicar | banco: T9 (2 casos) · testes já existentes do botão de seguir |

Ambiente: FASE A, B e C aplicadas e reaplicadas; reversão interrompida quando há etapas; reversão
aplicada e reaplicada; conferência de que nada da v2.1 sobra e nada antigo se perde; reaplicação
depois da reversão.

Telas: 20 testes das regras (`src/test/operon-v21.test.ts`) e uma passagem no navegador pela
prévia, em tela larga e em celular.

**Não foi testado:** nada contra o banco real; o `teste_negativo_governanca.py` do Hermes, que não
foi enviado; o envio de e-mails e avisos, que não foi alterado.

## 7. Prévia das telas

Endereço: `/editais/curadoria/previa-v21`, só para quem tem acesso à curadoria. Dados de exemplo
inspirados nos cenários do contrato. Não lê nem grava no banco.

- **Curadoria:** resumo e objetivo; elegibilidade com a sugestão do Hermes, a evidência oficial e
  o valor aprovado lado a lado, com aceitar, editar e rejeitar; matriz por tipo, papel e natureza;
  conflito com os trechos divergentes lado a lado; recursos em três níveis; cronograma por rodada e
  etapa; marca de atualização oficial pendente; histórico com quem aprovou e quem executou;
  publicação bloqueada com a lista de pendências.
- **Catálogo do usuário:** busca e filtros de situação, abrangência, visão Espírito Santo ou
  nacional, participante, natureza, papel e participação sob condição; chamadas futuras como
  "Abre em"; restrição a fins lucrativos em destaque; chamadas sem informação confirmada contadas à
  parte; acompanhar e deixar de acompanhar.

Mudança pequena fora da prévia: o portal atual passa a reconhecer `restricao_ies = pendente_conflito`
e mostra "regra para IES em esclarecimento", em vez de não mostrar nada. Só tem efeito quando o
valor existir no banco.

## Integração das propostas da Finep (24/12/2026)

A prévia ganhou a aba "Propostas do Hermes" (`/editais/curadoria/previa-v22?aba=propostas`). Ela lê, somente para consulta, os registros individuais de `oe_extracao` com `campo = 'elegibilidade_participante'` e `status = 'pendente'`. O resumo `elegibilidade_participantes_sugerida` não é usado.

Conferido nos dados reais: 22 classificações em 7 editais da Finep, sendo 14 permitidas, 2 condicionadas e 6 pendentes (5 cooperativas e 1 empresa em parceria opcional). Nenhuma nasce aprovada.

Regras aplicadas:
- Aprovar, corrigir ou rejeitar é decisão humana, uma proposta por vez. A decisão fica só na sessão: nada é gravado até a fase A existir, porque `oe_elegibilidade` ainda não existe em produção.
- Não entra na matriz definitiva a classificação sem papel confirmado, sem natureza jurídica, sem evidência, em análise pendente ou com ICT privada com fins lucrativos.
- Cooperativa aparece como "Outra: Cooperativa". Parceria obrigatória e opcional têm selos distintos; quando o documento não diz, a tela informa isso.
- A exigência "só executora ou coexecutora" da ICT pública federal aparece como específica dessa esfera, sem se estender às demais.
- Contrapartida: exigência, critérios de cálculo e percentual aparecem separados. Percentual não informado fica como pendente; ausência de menção fica como informação desconhecida, nunca como "não há exigência".

Limites conhecidos:
- As propostas não trazem o campo de território nem a página do documento; a tela mostra "não informada na proposta".
- `documento_id` vem vazio: o documento e as retificações são os endereços gravados dentro do JSON da proposta.
- O documento de encerramento da Finep não foi recebido; a conferência foi feita contra os registros do banco.

Testes: `src/test/operon-propostas-elegibilidade.test.tsx`, 13 testes sobre uma cópia dos 22 registros reais.
