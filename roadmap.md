# Roadmap — Service Desk Acadêmico
- [x] Operon valores: revisão opcional recolhida da classificação autorizada, sem inferência nem confirmação automática; 409 testes passaram e oito cenários em computador/celular conferidos com dados controlados e sessão interceptada, sem gravações reais ou publicação. Edição, salvamento e publicação individual reutilizam a mesma validação.
- [x] Service Desk: botão Gerar PDF nas listas (fila do admin, Minha Caixa, Aguardando solicitante, Solicitações, Histórico, Revogações de VPN), com os filtros da tela; testes passaram.
- [x] Retorno /admin nos cabeçalhos Operon, Fomento e Service Desk; 37 testes passaram, sem mudar autenticação ou permissões.
- [ ] Conferir retorno dos portais com sessão real. Bloqueio: Supabase externo sem sessão autenticada disponível para teste automatizado.

- [x] Operon valores: confirmação individual com observação específica, ausência sem zero nem confirmação; 33 testes passaram e compilação sem erros, somente preview, nenhuma alteração de dados em produção.
- [ ] Operon valores: conferir confirmação no portal com sessão real. Bloqueio: Supabase externo sem sessão de teste; dados de produção não serão usados para testes de gravação.

- [x] Operon portal fases 1 e 2: menu lateral, Visão geral com indicadores e gráficos, Chamadas com ordenação/chips/filtros salvos/CSV/painel lateral/Seguir na linha, Prazos, Meus alertas e Fontes; 202 testes passaram.
- [x] Operon ajustes do portal: data de publicação prefere a agência (conferência vira "aproximada" com tooltip e marca no CSV), Saúde das coletas por fonte (Ok/Atenção/Falha/Sem coleta, 36h e falhas seguidas, último erro expansível) e Indicadores de usuários na Curadoria via RPC agregada com aviso elegante enquanto a função não existe; 218 testes passaram, compilação sem erros, sem publicar.
- [ ] Operon painel de usuários da Curadoria: aplicar a RPC agregada oe_indicadores_usuarios no banco. Bloqueio: SQL em revisão pelo proprietário (outra branch); a UI já trata a ausência da função.

- [x] Operon menu de usuário nas três telas, perfil com edição do próprio nome, Curadoria por papel efetivo, Meus alertas e logout exclusivo; 186 testes passaram, compilação sem erros, sem publicar ou alterar banco.
- [ ] Operon menu: conferir edição e leitura do nome com conta real. Bloqueio: Supabase externo sem sessão autenticada de teste disponível.

- [x] Complemento Telegram: aviso de conta, expiração local com novo código, opção desativada sem vínculo e proteção Ver como; 129 testes Vitest passaram, compilação sem erros, sem mudanças de banco.
- [ ] Complemento Telegram: conferir vínculo real pelo Hermes. Bloqueio: Supabase externo sem sessão autenticada de teste; a RPC não informa códigos expirados antes de abrir Meus alertas, portanto o aviso local cobre somente códigos observados nesta tela.

- [x] Operon acabamento: filtro UF removido preservando os tipos da fonte, prazo genérico sem rodadas com mensagens de situação preservadas, fontes ativas para curador sem organização e cache separado do painel; 104 testes passaram e compilação sem erros.

- [x] Operon: CAPES, fontes institucionais dinâmicas por RLS, filtros de esfera/UF e prazo não divulgado; 95 testes passaram e compilação sem erros, contraste CAPES 6,23:1.
- [ ] Operon fontes: conferir filtros com conta real em computador/celular. Bloqueio: Supabase externo sem sessão de teste disponível.

- [x] Fase 1 — Fundação institucional (instituições, membros, grupos, configurações, painel /servicedesk)
- [x] Fase 2 — Programas, alunos, professores (orientador = professor "pode orientar"), importação Excel versionada
- [ ] Fase 3 — Primeiro acesso por matrícula, catálogo, workflow, termo + hash, serviço VPN CAPES
- [ ] Fase 4 — Notificações Resend, alerta 7 dias, prorrogação, revogação, dashboards por grupo
- [x] Homologação Fase 2 (testes automáticos + prazos no banco); 7º programa removido
- Requisito Fase 3: dados institucionais somente leitura + "Informar divergência"
- Requisito Fase 3: aluno cadastra com e-mail pessoal; professor só com e-mail do domínio da instituição (UVV @uvv.br)

- [x] Operon Editais etapa 1: tela de curadoria em /editais/curadoria
- [x] Operon Fomento: login exclusivo, redirecionamentos e saída para /editais/login
- [x] Operon: campos e restrições para IES, saída exclusiva e recuperação com retorno ao módulo (17 testes e caminhos públicos conferidos; fluxo com conta real não disponível neste projeto)
- [x] Operon: selos por fonte, filtros vigentes/julgamento e confirmação de publicação sem rodadas (26 testes passaram; conferência com conta real indisponível)
- [x] Operon: abrangência nos filtros, cartões e edição da curadoria (35 testes passaram; gravação real aguarda coluna e sessão de teste)
- [x] Operon portal etapa 1: painel com busca/abas, ficha publicada, eventos liberados e seguir/deixar de seguir; 55 testes passaram, compilação sem erros e rotas exigem login Operon.
- [ ] Operon portal: conferir apresentação em computador/celular e seguir/deixar de seguir com conta real. Bloqueio: Supabase externo sem sessão de teste disponível.
- [x] Operon curadoria: status e abas com contagem, publicação visível com rollback, despublicação confirmada e aviso de alterações não salvas; 66 testes passaram, compilação sem erros, portal preservado.
- [x] Operon ficha/curadoria: tipos locais vinculados aos campos gerados da migração 006, TL;DR editável e público, linha do tempo derivada e textos completos; 76 testes passaram e compilação sem erros, sem alterar acessos ou outras telas.
- [x] Operon IA de curadoria: extração PDF, OpenRouter, sugestões revisáveis e confirmação das rodadas; OPENROUTER_API_KEY salvo pelo formulário seguro e função instalada.
- [x] Operon IA: 80 testes da suíte e 9 testes Deno passaram, validação Deno sem erros e função instalada bloqueia JWT inválido com 401; sem alterações em login, rotas ou portal.
- [ ] Operon IA: apresentação autenticada em computador/celular e gravação confirmada de rodadas. Bloqueio: Supabase externo sem sessão de teste disponível; extração com PDF oficial e chamadas reais OpenRouter verificadas diretamente, sem gravação.
- [ ] Operon curadoria: conferir publicação/despublicação com conta real e apresentação em computador/celular. Bloqueio: Supabase externo sem sessão autenticada disponível para teste.
- [x] Operon IA: erro 502 reproduzido como timeout do reserva; raciocínio desativado, erros específicos e diagnóstico seguro, correção instalada; PDF oficial retornou sugestões validadas em 19 segundos, sem gravação; 80 testes Vitest e 15 Deno passaram.
- [x] Operon IA: DeepSeek v4.1 Flash substitui Nemotron nas duas tentativas; função instalada, 16 testes Deno passaram e PDF oficial retornou sugestões validadas em 14 segundos sem gravação.
- [x] Operon IA: TL;DR validado com PDF oficial após separar síntese/evidência e exigir JSON estruturado; todos os nove campos passaram na validação real, 18 testes Deno passaram, sem gravação automática.
- [x] Operon IA: CPU Time exceeded confirmado nos logs; leitura em lotes autenticados da mesma função instalada, 23 testes Deno e 80 Vitest passaram; PDF oficial completo (39 páginas) gerou TL;DR e nove campos sem gravação. Chamada instalada bloqueou sessão ausente com 401; geração autenticada no ambiente hospedado ainda depende de sessão válida.

- [x] Operon API para Claude Code: endereço só de leitura protegido por chave, com publicados e pendentes (rascunho/em revisão), descartados nunca; 9 testes passaram.
- [ ] Operon API: primeira consulta com a chave real. Bloqueio: a chave fica só com o usuário.

- [x] Operon prévia: sete contrapartidas vigentes, sete superadas no histórico, revisão independente e documentos enriquecidos; 346 testes passaram e celular conferido com cópia real isolada, sem gravação ou publicação.
- [ ] Operon contrapartidas: validação visual pela conta real de curador. Bloqueio: Supabase externo não disponibiliza sessão autenticada para teste automatizado; aguarda Alessandro na prévia.

- [x] Operon fase A definitiva: SQL com decisão atômica, reversão, conferência de preservação e relatório; 61 testes da fase A sozinha e 111 do pacote completo passaram em banco isolado. Nada executado em produção.
- [ ] Operon fase A: execução em produção. Aprovada tecnicamente por Alessandro em 24/12/2026; bloqueio: só ele executa, no SQL Editor, seguindo ORDEM_IMPLANTACAO_FASE_A.md (backup restaurável e escritas suspensas).
- [ ] Operon: ligar a aba Propostas do Hermes à função de decisão. Bloqueio: a função só existe depois da fase A em produção.

- [x] Operon fase A revisão final: SQL com decisão exclusiva, evidências protegidas, território desconhecido, condições e contrapartida persistente; 129 testes SQL, 20 HTTP e dois cenários concorrentes passaram; regressão futura 114 testes; backup/restauração e reversão verificados em banco isolado. Entrega somente SQL, relatório e ordem; nada em produção.

- [x] Operon prévia: aba "Ficha com propostas" abre rascunhos de qualquer fonte já com as propostas vigentes do Hermes (TL;DR, requisitos, restrição IES, matriz, contrapartida, abrangência, cronograma), "Usar sugestões selecionadas" só em tela e IA só para lacunas ou nova análise; 357 testes passaram e os sete rascunhos CNPq foram conferidos em computador e celular com cópia isolada dos dados reais, sem gravação.
- [ ] Operon ficha com propostas: validação visual pela conta real de curador e chamada real da IA. Bloqueio: Supabase externo sem sessão autenticada para teste automatizado; aguarda Alessandro na prévia.
- [x] Operon: propostas reais do Hermes para os sete CNPq consultadas em 25/12/2026; TL;DR, requisitos, matriz e contrapartida presentes. Abrangência ausente em seis e sem evidência explícita em 35/2026; são pendências documentais, não impeditivos de leitura da prévia.
- [x] Operon validação final CNPq: texto/JSON real, uso de todas as válidas só em tela, evidências/histórico e alertas semânticos; sete editais conferidos em computador/celular com cópia recém-consultada dos registros reais e sessão de teste interceptada. 372 testes passaram; sem IA, gravação, migração ou publicação. Validação com conta real permanece aguardando Alessandro.

- [x] Operon curadoria (tela atual): propostas superadas fora da seleção corrente, sucessora válida priorizada, só texto legível, histórico separado e bloqueio de conteúdo inválido, para todas as fontes e campos; 380 testes passaram e CNPq 22/2026 conferido em computador e celular com os registros reais e sessão de teste interceptada. Sem schema, dados, permissões ou publicação.
- [x] Operon curadoria: correção das superadas publicada com autorização de Alessandro.

- [x] Operon contrapartida pública: apresentação compartilhada no catálogo e ficha, dispensa explícita e orientação com link para incompletas; 403 testes passaram, computador/celular conferidos com exemplos e sessão interceptada na prévia. Sem publicação, consulta a rascunhos ou mudanças de dados/schema/permissões.

- [x] Operon curadoria simplificada (tela atual): propostas vigentes e válidas do Hermes carregadas nos campos vazios como sugestão não salva, conteúdo existente preservado com alternativa quando cortado/divergente/inválido, essencial primeiro e detalhes recolhidos, ação única de revisão com exceções e IA só como complemento. Conferido com CNPq 22/2026 e com os 39 rascunhos reais das cinco fontes (cópia de 25/12/2026) em computador, e em celular com o 22/2026 e um rascunho por fonte, com sessão interceptada; sem gravação, IA, schema, permissões ou publicação. Matriz e contrapartida estruturada ficam só para consulta até a fase A.
- [x] Operon curadoria simplificada: publicada em 25/12/2026 com autorização de Alessandro e conferida no domínio de produção (CNPq 22/2026 e 39 rascunhos no computador, amostra no celular, sessão interceptada, sem escrita nem IA). Etapa encerrada; a conferência com a conta real fica com o curador.
- [ ] Operon: textos de objetivo, público elegível e contrapartida ainda chegam cortados do Hermes em vários rascunhos (CNPq, FAPES, CONFAP, CAPES) e por isso não são carregados. Bloqueio: depende de nova coleta integral pelo Hermes.

- [x] Operon curadoria em bloco (tela atual): fila por situação vigente (abertos prontos, em julgamento, encerrados, pendências críticas), síntese e confirmação final do lote, arquivamento em bloco, duplicidades FAPES × CONFAP por decisão de sessão. Prévia sobre os 36 rascunhos reais (cópia de 25/12/2026): 5 abertos prontos, 4 em julgamento, 0 encerrados, 27 pendências, 6 pares. Conferido em computador e celular com sessão interceptada e escritas bloqueadas. Sem schema, permissões, publicação ou gravação.
- [x] Operon curadoria em bloco: interface publicada em 25/12/2026 e conferida em produção (computador e celular, sessão interceptada, escritas bloqueadas); prazos comparados no fuso correto e fluxo contínuo reconhecido. Fila: 6 abertos prontos, 4 em julgamento, 0 encerrados, 26 pendências, 6 pares.
- [x] Operon curadoria em bloco: primeiro lote publicado em 25/12/2026 com autorização de Alessandro (Finep 1060720, 1057230, 1171625, 1336861 e CNPq 37/2026). Banco conferido: 20 publicados, 31 rascunhos e 107 descartados; quatro Finep nacionais e CNPq internacional; 20 propostas usadas revisadas; eventos e envios dos cinco permaneceram em 5 e 2, sem avisos novos.
- [x] Operon curadoria em bloco: pares FAPES × CONFAP como oportunidade única (ficha principal + fonte complementar, sem descarte) e acompanhamento de resultados separado das novas oportunidades. Conferido em computador e celular sobre cópia dos dados de 25/12/2026, com escritas bloqueadas; 510 testes. Fila atual: 3 novas prontas, 6 em acompanhamento, 6 fontes complementares, 16 pendências.
- [x] Operon curadoria em bloco: interface dos pares publicada junto da retirada CONFAP autorizada em 25/12/2026.
- [ ] Operon: publicação do próximo lote de fichas principais FAPES/CONFAP 121. Bloqueio: não autorizada; esta rodada autorizou só arquivar CONFAP 52 e acompanhar os cinco CONFAP de segunda fase.

- [x] Operon: lote de retirada CONFAP 52/112/116/117/118/119 preparado para confirmação, apenas consulta. Banco atual conferido: 20 publicados, 31 rascunhos, 107 descartados. Cinco de segunda fase com cronogramas preservados; 52 sem prazo de submissão.
- [x] Operon: lote aceito em 25/12/2026; exclusivamente CONFAP 52 arquivado. 112/116/117/118/119 permanecem rascunhos no acompanhamento confirmado, excluídos persistentemente da lista pendente e protegidos nas ações individuais e de lote. Banco conferido: 25 restantes, 30 rascunhos (5 acompanhados), 20 publicados e 108 descartados. Hashes do conteúdo, cronogramas e coletores preservados; seis eventos e zero envios inalterados. 512 testes passaram e reload em computador/celular conferido com cópia atual dos dados, sessão interceptada e escritas bloqueadas.

- [x] Operon: interface publicada e conferida no domínio de produção em 25/12/2026 (bundle index-Agcn0V-b.js), computador/celular, leitura e reload: 25 oportunidades pendentes, cinco CONFAP no acompanhamento não selecionáveis; ficha individual bloqueia publicação e arquivamento. Conferência com sessão interceptada e cópia atual dos dados reais, escritas bloqueadas; sessão real de curador indisponível no Supabase externo.

- [x] Operon próximo lote, prévia isolada (draft, 25/12/2026): aba "Próximo lote (prévia)" com revisão por exceção de CAPES 29, 31, CONFAP 121, sete chamadas para acompanhamento (CAPES 5/16/17/18/21, FAPES FOREST e 28/2026) e FAPES Brasil–Illinois; decisões só de sessão, gravações do Operon bloqueadas na prévia. 527 testes; computador e celular conferidos com cópia de 10:26 UTC, sessão simulada e escritas interceptadas. Banco conferido antes e depois: 158 editais, 20 publicados, 108 arquivados, 30 rascunhos, 242 eventos, 44 envios.
- [ ] Operon próximo lote: execução real (publicar, registrar acompanhamento das sete, ajustar Brasil–Illinois). Bloqueio: aguarda decisões e autorização de Alessandro; Move Africa depende de o portal distinguir chamada anunciada; a trava de prévia deve sair antes de levar o código à versão principal.

- [x] Landing ProjetoGO: quatro módulos, pré-projeto identificado como previsto, benefícios compactos e rodapé alinhado. Computador/celular, âncoras, quatro destinos e Entrar conferidos; 9 testes de acessos passaram, verificação sem erros. Sem mudanças de dados ou autenticação; não publicada.

## Página inicial
- [x] Página original de 29/12 restaurada, anterior à reorganização por módulos, com título, textos, seções e rodapé originais. Computador/celular e acesso ao portal conferidos; 9 testes passaram, sem publicar nem alterar dados.
- [x] Página original de 29/12 mantida e publicada em 31/12/2026 com autorização de Alessandro. Produção conferida: título "ProjetoGO | Gestão de Editais e Projetos de PD&I", H1 "Gerencie editais e propostas com eficiência", 9 seções e os botões Solicitar Demonstração / Acessar Portal / Sou Proponente, em computador e celular.
- Ajustes do documento cancelados a pedido de Alessandro; não retomar formulário, SEO ou imagem sem nova autorização. A tabela privada criada permanece sem vínculo com a página.
