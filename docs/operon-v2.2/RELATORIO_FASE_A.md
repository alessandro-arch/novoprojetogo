# Operon v2.2 — relatório de testes da revisão final da fase A

Pedido de Alessandro em 24/12/2026; testes em 25/12/2026 (UTC). **Para aprovação, não para execução automática.** Nenhum SQL foi executado em produção, o portal não foi publicado e nenhuma aprovação de teste da prévia foi persistida.

## Resultado executivo

A revisão fecha os atalhos de decisão direta na API, preserva condições e identificação na matriz, trata território ausente como desconhecido e persiste a revisão de contrapartida no próprio `oe_extracao`, com registro humano auditável. Não ativa B/C.

**Limite importante:** a chave administrativa atual do Hermes não se torna uma credencial de menor privilégio. As proteções dos dois campos estruturados e da matriz valem também para `service_role`, mas a chave mantém poderes amplos sobre outros campos, tabelas e administração de contas. A fase C e a substituição/invalidação da chave continuam necessárias. O SQL atual da futura fase C ainda permite alterar metadados de documentos referenciados: esse limite foi reproduzido e está documentado abaixo.

| Verificação | Resultado final |
|---|---|
| Fase A: comportamento SQL, preservação e pós-reversão | **129/129** |
| HTTP real com PostgREST isolado, JWTs sintéticos e papéis de acesso | **20/20** |
| Concorrência com duas conexões reais ao banco | **2/2 cenários** |
| Etapas de migração, reaplicação, backup conferido, restauração, reversão e recusas preventivas | **nenhuma falha** |
| Regressão A+B+C em outro banco isolado, incluindo o papel futuro do coletor | **114/114**, nenhuma etapa de ambiente com falha |

B/C foram testadas somente em PostgreSQL descartável, sem ligação com o projeto real. Os casos `LACUNA-*` passam quando **demonstram um risco existente**; não significam que a proteção correspondente já foi implementada.

## 1. Estrutura revisada, no mesmo contrato e no mesmo public

- `oe_elegibilidade`: mantém edital, tipo, papel, natureza, forma, estado, condição e território; acrescenta `condicoes_aplicaveis`, `identificacao` e `territorio_declarado`.
- `oe_elegibilidade_evidencia`: múltiplas evidências, com `aspecto` (`elegibilidade`, `territorio`, `condicao`, `identificacao`).
- `oe_elegibilidade_historico`: criação/alteração, antes/depois, executor, papel e aprovador.
- **Único registro de decisão:** `oe_proposta_decisao`, para os dois campos estruturados. Guarda proposta original, resultado, evidências, decisão, motivo, autor e data. É trilha de auditoria, **não estrutura publicada de contrapartida**.
- `oe_rodada`: as sete colunas aditivas já previstas, vazias nas rodadas existentes.
- `oe_edital.restricao_ies`: vocabulário atual preservado, com `pendente_conflito` acrescentado.

A versão anterior, ainda não aplicada, previa `oe_elegibilidade_decisao`; esta revisão a substitui por **um único registro genérico**, sem manter os dois em paralelo. A leitura real confirmou que a estrutura da fase A ainda não existe. Se a versão anterior estiver aplicada em outro ambiente, o SQL para e exige reversão antes desta versão; não converte decisões silenciosamente.

### Mudança deliberada em relação à entrega anterior

A fase A agora cria **quatro triggers em oe_extracao**, restritos a `elegibilidade_participante` e `contrapartida_estruturada`. É necessário para impedir decisões diretas inclusive com a chave atual. Não cria novos triggers em `oe_edital`, `oe_documento` ou `oe_evento`, não ativa bloqueio de publicação e não cria o papel do coletor.

Cada tabela pública nova recebe privilégios explícitos, RLS e políticas no bloco de criação. Privilégios padrão amplos são revogados, inclusive escrita no registro de decisões e DELETE/TRUNCATE nas tabelas novas. A reaplicação foi testada.

## 2. Decisão atômica e contornos de API

`oe_eleg_decidir(_extracao_id, _decisao, _classificacao, _evidencias, _motivo, _previas_conferidas)`:

1. Verifica `auth.uid()` e `oe_is_curador()` no banco.
2. Trava a proposta pendente com FOR UPDATE.
3. Aprova como veio, aplica correções expressas ou rejeita com motivo.
4. Confirma a classificação e suas evidências na mesma transação.
5. Valida coerência, ICT, condição, identificação de Outra, documento do mesmo edital, evidência mínima e território.
6. Marca a proposta, carimba revisor/data e grava a decisão.

A função é SECURITY DEFINER, com tabelas qualificadas e search_path fixo. Só `authenticated` pode chamar; dentro dela, o banco verifica se é curador real. Visitante e `service_role` não executam. A autoria vem da sessão, não de parâmetros de aprovador.

Fora das funções, a API executa como authenticated/service_role e os triggers barram confirmação da matriz, revisão de proposta e evidência avulsa na matriz confirmada. Dentro da função, o papel corrente é o dono e a identidade humana é revalidada. Manutenção explícita pelo proprietário no SQL Editor é uma exceção administrativa, não acesso de curadoria nem do coletor.

| Tentativa reproduzida | Resultado |
|---|---|
| Aprovar/editar/descartar proposta diretamente em oe_extracao | recusada |
| Coletor revisar os dois campos mesmo fornecendo UUID de curador | recusada |
| Criar proposta já aprovada ou carimbar revisor em pendente | recusada |
| Renomear campo, aprovar e renomear de volta | recusada |
| Confirmar matriz por inserção/atualização direta | recusada |
| Alterar classificação confirmada diretamente | recusada |
| Fabricar, alterar ou apagar decisão pela API | recusada |
| Alterar, reabrir ou apagar proposta já decidida | recusada |
| Revisão sem decisão correspondente no commit | recusada pela segunda barreira deferred |
| Segunda evidência inválida dentro da função | nenhum estado parcial persiste |
| Duas decisões na mesma proposta | uma persiste, outra espera e recebe conflito |

BY*, AT* e PM* foram complementados por **HTTP real**, não serviço substituto: PATCH direto retornou 403; RPC autorizada persistiu decisão+autoria; evidência inválida retornou 400 sem estado parcial; superada retornou 409. O código SQL de conflito é PT409 para que a API não apresente conflito legítimo como erro genérico 500.

## 3. Evidências confirmadas e limites da credencial

### Proteções efetivas da fase A

- A coleta não acrescenta evidência a classificação **confirmada**, com a chave atual nem com o papel futuro da fase C. Curador também não acrescenta diretamente sem decisão registrada.
- Uma classificação **proposta** pode receber evidências da coleta. Confirmá-la exige informar quantas evidências prévias foram conferidas em `_previas_conferidas`; se outra entrou depois da leitura, a conferência diverge e a decisão para.
- A decisão registra evidências prévias conferidas e novas, sem aceitação silenciosa.
- Inserção concorrente de evidência espera a decisão terminar e é recusada se a classificação foi confirmada.

A regressão do papel futuro encontrou um contorno de RLS: FOR SHARE aplicava a política de atualização (só propostas), e confirmado podia parecer inexistente ao trigger. A correção relê o status pela política de leitura depois da trava e recusa alvo ausente/inacessível. C21 passou após a correção, sem ampliar permissões.

### Riscos que permanecem

1. **Chave atual service_role:** ignora RLS e ainda escreve campos curados de oe_edital, revisa extrações de outros campos (inclusive legado), lê outras tabelas e reescreve propostas ainda pendentes. A fase A não muda esses acessos antigos. LACUNA-C1/C2/C3 reproduzem esses poderes.
2. **Poder administrativo sobre contas:** o banco confia na identidade de uma sessão válida de curador; não consegue provar como ela foi obtida. A credencial administrativa atual permanece um risco além das políticas da matriz. Nenhuma sessão real foi obtida ou usada dessa maneira; LACUNA-S1 só demonstra que uma sessão válida de curador passa na verificação. **Não declarar o coletor plenamente isolado da curadoria enquanto conservar poderes administrativos de contas.** Referência: [documentação dos métodos administrativos do Supabase](https://supabase.com/docs/reference/javascript/auth-admin).
3. **Documentos:** evidências e decisões confirmadas não mudam pelo coletor; porém, a chave atual altera os metadados de oe_documento referenciado. O SQL atual da futura fase C também permite essa atualização. LACUNA-C-DOC reproduz o limite nos dois ambientes. **C não resolve esse ponto sozinha**: exige versões documentais imutáveis no Hermes e, se desejado, proteção adicional em revisão futura. Esta entrega não altera antecipadamente C nem declara essa proteção já existente.
4. **Proprietário do banco:** pode fazer manutenção e remover controles. A trilha é imutável nos privilégios concedidos à API/curadoria/coletor, não inviolável para o administrador. As impressões MD5 do backup comparam integridade; não são assinatura criptográfica nem defesa contra administrador malicioso.

C + credencial restrita **e invalidação da chave antiga** fecham os acessos amplos previstos para aquela fase, mas não substituem a revisão documental acima. Criar só o papel sem trocar a chave não fecha os riscos.

## 4. Território ausente é desconhecido

- `territorio = NULL` significa **desconhecido**, nunca qualquer UF/nacional.
- `territorio_declarado` conserva o texto da proposta sem autorizar filtro.
- A coluna do filtro aceita nacional ou siglas de UF normalizadas. Texto não reconhecido na correção é recusado; texto de proposta sem comprovação fica só declarado.
- Nacional exige evidência com aspecto territorio e trecho declarando abrangência nacional ou participação de qualquer UF. Trecho estadual rotulado como territorial não autoriza nacional.
- A validação é repetida no banco; evidência territorial não substitui evidência de elegibilidade.
- A restrição pertence ao participante **e papel**: coexecutora no ES não muda a proponente nem outra categoria do mesmo edital.

As 22 propostas reais trazem Todo Brasil, mas não evidência territorial separada no formato exigido. Ao aprovar sem acrescentar essa evidência, o texto é preservado e o filtro fica desconhecido. Não reescreve a proposta nem infere território pela fonte nacional ou por empresa brasileira.

**Limites:** o teste textual não interpreta juridicamente um documento inteiro; uma frase fora de contexto exige análise humana. Também não foi alterado o filtro demonstrativo da prévia: ao integrar a matriz, a tela deverá usar confirmado+nacional, sem fallback para abrangência do edital ou território ausente. A estrutura da fase A nasce vazia.

## 5. Condições, Outra e evidências na matriz

- Aprovar conserva condição, lista completa de condições aplicáveis, identificação e evidência original.
- Corrigir muda só chaves expressas, mantendo as demais; registra motivo.
- Outra exige identificação explícita **na matriz**, não somente na decisão.
- Identificação normalizada entra na chave única: participantes Outra diferentes coexistem no mesmo edital/papel/natureza, sem duplicar o mesmo.
- Evidências de condição e identificação entram com seus aspectos. Trecho integral não é cortado a 200 caracteres; esse limite continua só no trecho_origem de oe_extracao.
- ODT sem paginação estável mantém página nula; item/referência não são fabricados.

MA* usa dados reais copiados. A cooperativa do Anexo 7 de FINEP-1336861 mantém condição de parceria, três condições aplicáveis e documento correto. A correção jurídica usada nesse teste é **sintética/local**, não decisão real em produção.

## 6. Contrapartida no mecanismo existente

`oe_contrapartida_decidir(_extracao_id, _decisao, _correcao, _motivo, _conferido)` usa oe_extracao:

- Aprovar mantém valor integral e grava aprovado, revisor/data.
- Corrigir mescla chaves expressas, grava JSON resultante e editado; o original fica em oe_proposta_decisao.proposta.
- Rejeitar preserva texto e grava descartado+motivo.
- Uma decisão por proposta, só curador autenticado. Aprovar/corrigir exige conferência declarada.
- Números desconhecidos continuam nulos; zero, texto e negativo não substituem percentual/valor mínimo desconhecido. Não completa valores automaticamente.
- Lacunas declaradas são mantidas. Remover lacuna geral exige evidência nova; remover lacuna de limites exige evidência específica com trecho e documento do edital.
- Exige documento real do mesmo edital; não cria documentos, IDs, páginas ou fontes.
- As sete superadas não são aprovadas/corrigidas/rejeitadas como vigentes. Nem podem ser reabertas por troca do JSON ou apagadas para recriar sem marca, inclusive pelo coletor.
- Não altera elegibilidade, não escreve oe_edital.contrapartida, não cria estrutura publicada e não toca os 57 legados.

CP* testa sete vigentes, sete superadas (três decisões por superada), nulos, evidência inválida, revisão independente, histórico e reabertura. O percentual 12,5% usado em um teste é **sintético**, não extração nem valor oficial.

**Limite:** o banco verifica formato, vínculos e presença de evidência nova; não prova sozinho que ela resolve semanticamente cada faixa de faturamento. A conclusão exige conferência humana.

## 7. Preservação

Produção consultada apenas por leitura:

| Grupo | Estado confirmado nesta revisão |
|---|---|
| elegibilidade_participante | 22 pendentes, sem revisor |
| contrapartida_estruturada | 14 pendentes, sem revisor; cópia separa sete vigentes e sete superadas |
| contrapartida legado | 57: 49 pendentes, quatro aprovadas, quatro editadas |
| Estrutura fase A | ausente |
| CREATE em public para anon/authenticated/service_role | ausente |

As 22+14 propostas de teste mantêm IDs, textos e datas da cópia real validada. Impressões iguais às referências de produção: `f6610334d1dfb6fcf72e612e04f3de06` e `f0806a7fa99058c7e33c252169c70b17`.

As seis tabelas copiadas mantêm impressão idêntica antes/depois de migrar, reaplicar, testar, reverter e migrar novamente. Testes com decisões persistentes usam propostas adicionais locais, não as 36 originais. Nenhuma aprovação temporária da prévia foi lida/reaplicada.

**Limite:** os 57 legados do espelho são sintéticos, distribuição 49/4/4, não cópia integral dos textos reais. O proprietário fará a conferência de produção na janela pausada. A migração verifica backup e recusa alteração de linha existente.

## 8. Testes de ambiente, backup e diferenças

### Reprodução

PostgreSQL 17.12 por socket local, sem conexão real; PostgREST 16.4 somente em 127.0.0.1, com JWTs sintéticos. Usuários fictícios, sem login do Alessandro. Outro PostgreSQL descartável testa B/C.

Roteiros no projeto (não executar em produção):

```text
nix shell nixpkgs#postgresql_17 nixpkgs#postgrest -c bash docs/operon-v2.2/testes/rodar_fase_a.sh
nix shell nixpkgs#postgresql_17 -c bash docs/operon-v2.2/testes/rodar_testes.sh
```

### Provas

- Migração recusada sem backup, sem estrutura parcial.
- Duas cópias imediatas sem colisão/sobrescrita; seis tabelas conferidas por conjunto.
- Recusa quando há escrita após a cópia; recusa de trava concorrente em cinco segundos.
- Aplicação/reaplicação idempotentes, dados iguais.
- Decisão duplicada concorrente: uma persiste. Evidência tardia: espera e é recusada.
- Dano local (linha alterada + outra apagada); restauração recupera originais e mantém linhas posteriores. Confere original coluna a coluna e preserva estado dos triggers.
- Reversão e repetição; backups fechados, estados humanos preservados, originais iguais.
- Reaplicação depois da reversão exige nova cópia quando conteúdo mudou; não restaura automaticamente a matriz.
- Regressões de ICT, incompatibilidade jurídica, naturezas/papéis, evidência integral, rodadas, acesso, futura publicação e futuro coletor.

Defeitos encontrados e corrigidos: RLS ocultando confirmado na guarda de evidência; colisão de backups no mesmo segundo; reabertura de superada por troca do JSON. Todos têm testes incorporados.

### Diferenças e riscos residuais

- Produção 17.6 na referência anterior; isolado 17.12. PostgREST real não consultado.
- Espelho reconstruído, não clone completo: não inclui todos os módulos/extensões, embedding vetorial, jobs e triggers fora do recorte. Arquivamento/Telegram reais não foram executados no espelho.
- Não houve teste pelo portal com conta real nem com o processo externo real do Hermes. HTTP/papéis foram exercitados localmente.
- Não há teste prolongado de carga, todos os níveis de isolamento ou falhas do servidor; concorrência cobre duas decisões e evidência tardia.
- Backup completo, retenção e restauração **real** não foram verificados; são condição do proprietário antes de implantar. O teste local prova o roteiro, não o backup real.
- Edital com classificação/decisão não pode ser excluído; Hermes deve respeitar isso.
- Confirmado não é substituído por outra proposta com mesma chave. Revisar matriz já confirmada exige fluxo próprio posteriormente aprovado; não há atualização direta para contornar histórico.
- A aba ainda não chama as funções persistentes; integração da tela/filtro territorial é posterior. A prévia segue temporária, não prova gravação real.

## 9. Ordem e aprovação

Detalhes em ORDEM_IMPLANTACAO_FASE_A.md: aprovação → pausa de escritas de coleta e curadoria → comprovar backup completo restaurável → conferir → copiar/conferir → fase A → conferir identidade dos dados → retomada controlada.

A fase A preserva coleta de pendentes e campos atuais, mas deve rodar **com escritas suspensas**, não apenas entre coletas. Nenhuma diferença de dados é aceita nessa janela. B/C continuam separadas; notificações, publicação e credencial não são ativadas.

**Pendências para autorização:** aprovação desta revisão; confirmação pelo proprietário do backup real restaurável e da pausa de todos os escritores; ciência dos riscos da chave atual e de versões documentais. Não executar decisões de teste em produção.
