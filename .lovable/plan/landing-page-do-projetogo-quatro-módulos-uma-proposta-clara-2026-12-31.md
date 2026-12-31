# Landing page do ProjetoGO: quatro módulos, uma proposta clara

## Objetivo
Apresentar o ProjetoGO como a plataforma que leva a instituição do edital certo ao projeto bem gerido, distinguindo os quatro módulos e preservando todos os acessos existentes.

## Análise da página atual e da anterior
A página atual foi lida em `src/pages/Index.tsx` e conferida no navegador em computador e celular. A versão anterior foi consultada no histórico anterior ao commit `432cea2` e nas seções de apresentação ainda presentes no projeto.

- A versão atual tem uma mensagem central mais forte, menos repetição e separa o radar de oportunidades da gestão após aprovação. Manter essa direção.
- A anterior explicava melhor os editais próprios, os públicos atendidos e os benefícios, mas acumulava muitas seções e duas chamadas finais semelhantes. Recuperar a informação útil, não a extensão.
- ProjetoGO Editais não aparece como módulo no conteúdo principal atual, embora seus acessos e telas continuem no projeto.
- O texto do Operon destaca Telegram, mas não menciona o acompanhamento por e-mail, erratas e resultados.
- Gestão está resumido a dois parágrafos e não explicita as dimensões de acompanhamento da captação descritas pelo dono.
- Service Desk aparece como faixa adicional, mas não explica protocolo, etapas ou a aplicação atual de VPN ao Portal CAPES.
- O rodapé ainda usa acessos genéricos e apresenta “Perguntas Frequentes”, “Política de Privacidade” e “LGPD” como texto sem destino.
- O clique em “Entrar” abriu a tela existente em `/login`; não foi exercitado login com credenciais.
- No celular, a mensagem principal fica legível e os botões têm destaque, mas o visitante precisa rolar antes de conhecer os módulos.

## Melhorias propostas, em ordem de implementação

### 1. Manter a mensagem central e melhorar a orientação inicial
Título: **Do edital certo ao projeto bem gerido**.

Texto de apoio proposto:
“Encontre oportunidades de fomento, publique os editais da sua organização e acompanhe projetos aprovados. Módulos para pesquisadores, universidades, empresas e agências de fomento.”

Ações: **Agendar demonstração** e **Conhecer os módulos**. Manter **Entrar** no cabeçalho com o mesmo destino atual. O acesso de pesquisador continua visível no bloco Operon.

### 2. Mostrar um mapa compacto dos módulos logo após a abertura
Quatro cartões ou atalhos com nome, função e destino na própria página:

| Módulo | Mensagem curta |
| --- | --- |
| Operon Fomento | Encontrar e acompanhar editais de fomento |
| ProjetoGO Gestão | Acompanhar captação e projetos aprovados |
| ProjetoGO Editais | Publicar editais próprios e avaliar propostas |
| Service Desk · adicional | Atender solicitações acadêmicas e administrativas |

Distinguir explicitamente radar de chamadas externas e publicação de editais próprios, evitando que o visitante confunda Operon com ProjetoGO Editais.

### 3. Detalhar os três módulos principais sem alongar a página
**Operon Fomento — Encontre o edital certo e acompanhe cada mudança.**
FAPES, CNPq, CAPES e Finep; prazos, documentos oficiais, erratas e resultados conferidos por curadoria humana. Seguir chamadas e receber avisos por e-mail; Telegram opcional. Botão **Acessar Operon Fomento**. Acrescentar uma nota discreta e separada dos recursos atuais: **“Previsto: apoio à redação do pré-projeto.”** Não informar data de lançamento, não criar botão para esse recurso e não apresentá-lo como disponível.

**ProjetoGO Gestão — Acompanhe a captação depois da aprovação.**
Projetos de agências de fomento e parcerias privadas, com bolsistas, rubricas, equipes e vigências. Leitura de termos de outorga com apoio de IA e captação por pesquisador, programa, área e financiador. Botão **Acessar ProjetoGO Gestão**.

**ProjetoGO Editais — Publique seus editais e organize as propostas.**
Publicação de editais da organização, recebimento de propostas, distribuição para avaliadores e acompanhamento da prestação de contas, conforme o posicionamento fornecido pelo dono. Público: universidades, empresas e agências de fomento. Botão **Acessar ProjetoGO Editais**.

Não prometer transferência automática entre módulos nem uma conta de acesso unificada.

### 4. Dar ao Service Desk uma apresentação própria, mantendo-o adicional
Título: **Da solicitação à conclusão, com histórico em cada etapa.**
Explicar protocolo, etapas, grupo responsável e histórico. Destacar o uso atual: liberação de VPN para o Portal de Periódicos CAPES. Não restringir a descrição apenas a alunos e professores: incluir solicitações acadêmicas e administrativas. Botão **Acessar Service Desk**.

### 5. Recuperar os benefícios da página anterior de forma compacta
Uma faixa com três benefícios concretos: documentos oficiais e revisão humana; acompanhamento das mudanças e dos prazos; organização da captação e dos projetos.

Encerrar com uma única chamada institucional: **Conheça os módulos para sua instituição**, usando o contato de demonstração atual. Não adicionar estatísticas, depoimentos ou garantias de segurança sem comprovação.

### 6. Alinhar o rodapé
Apresentar os quatro módulos com seus destinos existentes, manter a marca InnovaGO e contato atual. Preservar os acessos atuais de conta e administração, com rótulos claros. Não inventar destinos de documentos institucionais; textos sem página devem deixar de parecer links. Evitar ampliar promessas técnicas ou regulatórias não verificadas nesta análise.

## Direção visual
Manter azul-marinho, branco, tipografia atual, cantos arredondados e aparência institucional. Usar ícones discretos para diferenciar módulos e alternância leve de fundos para marcar seções. Dar mais informação útil ao espaço inicial, sem ilustração genérica nem retorno à página longa anterior. No celular, cartões empilhados, textos curtos e acesso “Entrar” sempre fácil de identificar.

## Detalhes técnicos e limites
- Alterar somente a apresentação da página inicial e suas seções; ajustar o rodapé apenas no contexto da apresentação institucional, verificando os demais usos antes de qualquer alteração compartilhada.
- Preservar `/login`, `/editais`, `/fomento/login` e `/servicedesk/login` e os fluxos próprios de acesso.
- Usar âncoras para os blocos da landing e navegação interna existente para os módulos.
- Nenhuma mudança de schema, dados, políticas, permissões ou autenticação.
- Nenhuma nova funcionalidade de pré-projeto neste trabalho.
- Não restaurar consultas de editais públicos da página anterior para preencher a apresentação; a proposta é institucional e não amplia acesso a dados.

## Validação
Conferir os quatro módulos, destinos dos botões e preservação de “Entrar” no navegador em computador e celular. Verificar legibilidade, rolagem horizontal e contraste. Rodar testes existentes relevantes e ler a verificação do projeto após as mudanças. Publicação será uma ação separada da aprovação deste plano.

## Decisão confirmada
A redação do pré-projeto é um recurso previsto, conforme confirmação do dono. A apresentação distinguirá essa previsão das funcionalidades atuais, sem prazo de lançamento ou alteração funcional.
