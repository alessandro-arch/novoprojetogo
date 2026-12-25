# Operon v2.2 — ordem segura de implantação da fase A

Revisão final solicitada em 24/12/2026. **Documento para aprovação; não é autorização de execução.** Nenhum SQL foi executado em produção. Não publicar o portal, não aplicar B/C e não importar as aprovações de teste feitas na prévia.

## Arquivos desta entrega

1. `conferencia_preservacao.sql` — somente leitura, antes/depois.
2. `backup_pre_fase_a.sql` — cópia adicional, conferida pelo próprio SQL; agora obrigatória.
3. `migracao_v2_2_fase_a.sql` — migração aditiva e transacional revisada.
4. `reverter_v2_2.sql` — reversão de estrutura, com cópia da matriz, evidências, histórico e decisões.
5. `restaurar_backup_pre_fase_a.sql` — recuperação de dados, último recurso, não faz parte da implantação normal.

Os arquivos são para execução pelo proprietário no SQL Editor do Supabase, com papel `postgres`. Não alterar a conexão do projeto nem criar um esquema de aplicação concorrente. Os esquemas `oe_backup_pre_fase_a` e `oe_backup_v2_2` são cópias fechadas de segurança, sem acesso pela API; não são novos catálogos nem fluxos de curadoria.

## 1. Aprovação e suspensão de escritas

- Alessandro aprova **esta revisão** e escolhe a janela de manutenção.
- Parar temporariamente todas as escritas do Hermes: agendamentos, execuções manuais, tentativas automáticas e processos em andamento. A Lovable não verificou esses controles externos e não os modificou.
- Suspender também as escritas de curadoria, inclusive por outras contas, scripts e API. Avisar os curadores e encerrar operações em andamento. Não basta escolher um horário de baixa coleta.
- Não suspender por flexibilização de RLS, mudança de credenciais ou desativação dos controles de autenticação. Leituras podem continuar; a migração não inclui uma tela de manutenção.
- Manter a suspensão até concluir a conferência pós-migração ou a reversão. As travas SQL são uma segunda barreira, não substituem a pausa operacional.

## 2. Confirmar backup restaurável antes de executar

- Conferir no painel do Supabase um backup completo recente, sua data, disponibilidade e procedimento de restauração. A retenção e a disponibilidade do backup real **não foram verificadas pela Lovable**.
- Confirmar a restauração desse backup em um banco descartável sob controle do proprietário, com as extensões necessárias. Não criar um novo projeto Lovable, não reconectar o app e não restaurar sobre produção para testar.
- Se não houver backup completo comprovadamente restaurável, **não autorizar a execução**. O teste local desta entrega prova o mecanismo com o espelho isolado, não substitui a validação do backup completo da produção.
- Executar `conferencia_preservacao.sql`; guardar o resultado datado fora do banco.
- Executar `backup_pre_fase_a.sql`. Ele trava as seis tabelas, copia os dados, relê cada cópia e compara contagem e impressão digital. Deve retornar seis linhas do mesmo conjunto, todas `conferido = true`. Guardar também esse resultado.
- A restauração adicional foi testada em banco isolado com uma linha alterada e outra apagada; recuperou as linhas originais e preservou as criadas depois da cópia. A conferência da cópia é obrigatória, mas o manifesto não é um comprovante de backup completo externo.

## 3. Executar apenas a fase A

- Executar integralmente `migracao_v2_2_fase_a.sql` no SQL Editor.
- Ela obtém travas de escrita nas seis tabelas, com limite de cinco segundos. Se uma operação em andamento impedir a trava, **aborta sem aplicar nada**.
- Ela verifica o conjunto mais recente da cópia adicional. Se os dados tiverem mudado desde a cópia, **aborta sem aplicar nada**: manter a pausa, refazer a cópia e começar a conferência de novo.
- Ela acrescenta estrutura, validações e proteções. Não confirma proposta alguma e não transforma testes da prévia em decisões persistentes.
- Antes do commit, compara novamente as seis tabelas com o estado de entrada. Se alguma linha existente mudar, a transação inteira é desfeita.
- Não executar os arquivos da fase B nem da fase C. A fase A não cria o papel `operon_coletor` nem o bloqueio de publicação.

## 4. Critérios de aceitação — antes de retomar escritas

Executar novamente `conferencia_preservacao.sql` e guardar o resultado.

Todos os critérios são obrigatórios:

- Impressões digitais e contagens dos dados existentes **idênticas** antes/depois. Não aceitar diferença como “coleta no intervalo”: as escritas deveriam estar suspensas.
- Preservação das 22 propostas de elegibilidade, sete contrapartidas vigentes, sete superadas e 57 legadas. Na referência lida para esta revisão: as 36 propostas estruturadas estão pendentes, sem revisor; as 57 legadas têm 49 pendentes, quatro aprovadas e quatro editadas. Se a produção tiver evoluído legitimamente antes da janela, a referência passa a ser o resultado imediatamente anterior à implantação, não os números históricos.
- As três tabelas da matriz (`oe_elegibilidade`, `oe_elegibilidade_evidencia`, `oe_elegibilidade_historico`) e o único registro de decisões (`oe_proposta_decisao`) existem, com RLS ligada e **vazios**.
- `oe_eleg_decidir` e `oe_contrapartida_decidir` existem, rodam como dono (`postgres`) e não têm execução para visitante ou `service_role`. Só `authenticated` pode chamá-las, e cada função verifica o curador real no banco.
- Os quatro triggers de decisão em `oe_extracao` estão ativos. Eles são restritos a `elegibilidade_participante` e `contrapartida_estruturada`; não substituir os triggers das demais tabelas.
- Sete colunas novas de `oe_rodada`, sem alterar rodadas antigas; vocabulário anterior de `restricao_ies` preservado, com `pendente_conflito` adicionado.
- Fase B ausente e papel da fase C ausente. Não deve haver publicação, confirmação, envio nem troca de credencial como efeito da implantação.

## 5. Retomar com o Hermes atual

- Liberar primeiro as escritas normais de propostas **pendentes** e coleta factual do Hermes, sem habilitar novos usos da matriz ou linhas de etapa em `oe_rodada`.
- Observar a primeira coleta normal e os erros dela. O SQL isolado demonstrou criação e enriquecimento de pendentes, documentos, rodadas, eventos e estado da fonte; não houve contato com o processo real do Hermes.
- Liberar a curadoria atual para os campos que já utiliza. A tela publicada atual filtra seus campos habituais e não grava os dois campos estruturados protegidos; seus salvamentos legados foram exercitados no espelho.
- A aba “Propostas do Hermes” continua sem ligação às funções de decisão. Sua integração persistente é uma etapa posterior, a validar na prévia com sessão real, **sem publicar por esta autorização**.
- Não fazer decisões de teste no banco real. Os testes HTTP e de concorrência desta entrega usam somente PostgreSQL e PostgREST locais descartáveis.

## 6. Reversão segura

### Se a migração abortar

A transação é desfeita. Não executar a reversão para “limpar”; verificar o motivo, manter a pausa de escritas e repetir a conferência/cópia somente depois de resolver a causa.

### Se a fase A terminar, mas algum critério não for aceito

1. Manter coleta e curadoria pausadas.
2. Guardar a conferência e os erros, sem editar linhas para forçar os números.
3. Executar `reverter_v2_2.sql`. Ele copia as tabelas novas e as colunas preenchidas para `oe_backup_v2_2`, fechado à API, e depois remove a estrutura da fase A. Não altera linhas existentes de propostas.
4. Comparar as contagens e impressões digitais das seis tabelas com a referência anterior.
5. Se houver linhas de etapa em `oe_rodada`, a reversão para. Não apagar automaticamente: é preciso decidir seu destino antes, pois sem as colunas novas seriam confundidas com rodadas de inscrição.
6. Se houver `pendente_conflito` em uso, seu vocabulário é mantido para não invalidar fichas; o SQL avisa. Não reclassificar automaticamente.

### Se já houver decisões humanas posteriores à fase A

- A reversão guarda essas decisões e os históricos em cópia fechada. **Não devolve propostas a pendente** e não apaga autoria.
- Contrapartida corrigida continua com o valor corrigido e status `editado` em `oe_extracao`; o original está no retrato `proposta` da decisão copiada.
- Não importar aprovações da prévia e não reaplicar decisões automaticamente. Recuperar a estrutura e os históricos, se necessário, exige uma decisão do proprietário sobre o conjunto de backup e sua conciliação com as linhas atuais.

### Se for necessário recuperar linhas antigas danificadas

Somente com nova aprovação específica, usar `restaurar_backup_pre_fase_a.sql`. Ele restaura o conjunto conferido mais recente: devolve conteúdo alterado e reinsere linhas apagadas. **Não apaga linhas criadas depois da cópia**. Confere cada linha original coluna a coluna e preserva o estado prévio dos triggers. A recuperação é transacional e aborta se não conseguir restaurar integralmente as linhas copiadas.

Para reaplicar a fase A depois de reverter, fazer **nova cópia conferida**. A migração nunca restaura automaticamente o registro de decisões removido pela reversão.

## 7. B e C permanecem futuras

- **B:** bloqueio de publicação só depois de autorização própria e de telas compatíveis. A não ativa esse bloqueio.
- **C:** validar os usos do Hermes, aplicar o papel de menor privilégio, trocar sua credencial e invalidar a antiga, mediante autorização própria. Criar o papel sem substituir a chave administrativa atual não fecha os riscos residuais.
- As proteções da fase A sobre propostas e matriz são importantes, mas não tornam a credencial atual do Hermes uma credencial de menor privilégio. Ver o relatório de testes.
