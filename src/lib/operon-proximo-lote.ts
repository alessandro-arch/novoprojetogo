// Prévia do próximo lote (pedido de 25/12/2026): revisão por exceção de dez chamadas e da FAPES Brasil–Illinois.
// Regras puras e decisões só de sessão: nada aqui grava, publica, arquiva, registra acompanhamento ou notifica.
// O dossiê vale só para os registros listados por ID; nenhuma redação ou regra daqui se aplica a outro edital.
import { fmtData, type EditalRow } from "@/pages/editais/CuradoriaPage";
import { acompanhamentoConfirmado } from "./operon-curadoria-state";
import { analisarEdital, NA_FILA, type AnaliseLote } from "./operon-curadoria-lote";
import { dadosDaLinha, separarVigentes, textoLegivel, trechoLegivel, type LinhaFicha } from "./operon-ficha-propostas";
import { ROTULO_ESTADO, ROTULO_NATUREZA, ROTULO_PAPEL, ROTULO_RESTRICAO, ROTULO_TIPO } from "./operon-v21";

export type Trilha = "publicacao" | "planejamento" | "acompanhamento" | "ajuste";
export const ROTULO_TRILHA: Record<Trilha, string> = {
  publicacao: "Candidato à publicação", planejamento: "Planejamento: chamada anunciada", acompanhamento: "Acompanhamento de resultados", ajuste: "Ajuste de texto",
};
export interface Evidencia { fonte: string; url: string; local: string; trecho: string }
export interface Opcao { valor: string; rotulo: string; explicacao?: string; /** Motivo pelo qual a opção não pode ser escolhida. */ indisponivel?: string; /** Mantém o ponto pendente: o edital não sai da fila. */ adia?: boolean }
export interface PontoDossie {
  chave: string; rotulo: string; /** Campo da ficha e da proposta do Hermes comparados. */ campo?: "quem_pode" | "resumo_tldr" | "abrangencia" | "prazo_submissao";
  conflitos: string[]; /** Redação corrigida proposta: só é usada se o curador escolher, e nunca é gravada pela prévia. */ corrigida?: string;
  evidencias: Evidencia[]; opcoes: Opcao[]; nota?: string;
}
export interface ExcecaoDossie { chave: string; texto: string; evidencias?: Evidencia[]; /** Some quando o documento com este trecho no endereço já estiver cadastrado. */ documentoAusente?: string }
export interface DossieEdital {
  id: string; apelido: string; trilha: Exclude<Trilha, "planejamento">; pontos: PontoDossie[]; excecoes: ExcecaoDossie[];
  /** Valores: sempre independentes do lote, nunca confirmados em bloco. */ valores: string; notas: string[];
}

const CAPES29 = "https://www.gov.br/capes/pt-br/centrais-de-conteudo/editais/edital_2945980_sei_2945324_edital_29_2026.pdf/@@display-file/file";
const CAPES31 = "https://www.gov.br/capes/pt-br/centrais-de-conteudo/editais/edital_2949935_site.pdf/@@display-file/file";
const CAPES21_ALT = "https://www.gov.br/capes/pt-br/centrais-de-conteudo/editais/edital_2935989_sei_2935908_edital_21_2026___alteracao.pdf/@@display-file/file";
const CONFAP121 = "https://confap.org.br/pt/editais/121/chamada-do-confap-para-apoio-complementar-a-marie-sk-odowska-curie-intercambio-de-pessoal-2027";
const MSCA = "https://marie-sklodowska-curie-actions.ec.europa.eu/actions/staff-exchanges";
const ILLINOIS = "https://fapes.es.gov.br/media/Editais/Diretrizes_Chamada%20Internacional_CONFAP-Brasillinois%202026.pdf";

const PENDENTE: Opcao = { valor: "pendente", rotulo: "Deixar pendente", explicacao: "O edital continua na fila até a decisão.", adia: true };
const HERMES_CONTRADIZ = "Contradiz os participantes da própria proposta ou o documento oficial: fica pendente.";
const opcoesTexto = (comHermes = false): Opcao[] => [
  { valor: "corrigida", rotulo: "Usar a redação corrigida proposta", explicacao: "Entra na revisão desta prévia. Nada é gravado." },
  { valor: "hermes", rotulo: "Usar o texto do Hermes como está", ...(comHermes ? {} : { indisponivel: HERMES_CONTRADIZ }) },
  { valor: "ficha", rotulo: "Manter a ficha como está" },
  PENDENTE,
];
const RETIRADA: PontoDossie = {
  chave: "retirada", rotulo: "Retirada das novas inscrições", conflitos: [], evidencias: [],
  opcoes: [
    { valor: "acompanhar", rotulo: "Retirar das novas inscrições e manter no acompanhamento de resultados", explicacao: "Sem arquivar, sem publicar e sem alterar rodadas, documentos ou coletores." },
    { valor: "pendente", rotulo: "Manter na fila de curadoria", adia: true },
  ],
};

export const DOSSIE: DossieEdital[] = [
  {
    id: "07db93f4-a8ea-45bc-a7e3-827b4f373f8e", apelido: "CAPES 29/2026 · Cátedra Chico Mendes (Universidade de Birmingham)", trilha: "publicacao",
    valores: "R$ 701.776,98 estimados por chamada e R$ 2.105.330,93 de custo global estimado das três chamadas (item 5.1). O lote não confirma valor: a ficha sai sem valor confirmado e a confirmação é individual, com observação.",
    notas: ["Áreas das chamadas: Ciências Ambientais, Mudanças Climáticas, Ecossistemas, Sustentabilidade, Sociedades e Meio Ambiente (item 4.1).", "As chamadas de 2028 e 2029 permanecem registradas como rodadas."],
    excecoes: [],
    pontos: [
      {
        chave: "quem_pode", rotulo: "Público elegível", campo: "quem_pode",
        conflitos: [
          "O texto novo do Hermes diz que a execução se dá pela instituição de vínculo, como executora. A observação da mesma proposta registra que não há instituição executora, e o edital trata de candidatura individual apresentada pelo próprio candidato (item 8.1).",
          "O texto novo omite requisitos do item 7.2 que constam do edital: residência no Brasil durante a seleção, 15 anos de experiência profissional, vedação de bolsa da mesma modalidade nos últimos 24 meses e a admissão de professor aposentado.",
        ],
        corrigida: "Candidatura individual de pesquisador (pessoa física) à Cátedra Chico Mendes, na Universidade de Birmingham, Reino Unido. O candidato deve: ser brasileiro nato ou naturalizado, ou estrangeiro com autorização de residência permanente no Brasil; residir no Brasil no momento da candidatura e durante todo o processo de seleção; ter título de doutor há pelo menos 15 anos e ao menos 15 anos de experiência profissional em sua área; ser docente e orientador em programa de pós-graduação reconhecido e recomendado pela CAPES nas áreas do edital, admitida a candidatura de professor aposentado; ter fluência em inglês; ter disponibilidade para dedicação integral às atividades; e não ter recebido bolsa da mesma modalidade (Cátedra no exterior) de agência pública federal nos últimos 24 meses. Bolsistas de pós-doutorado e de doutorado sanduíche não se candidatam diretamente: são indicados pelo catedrático depois de aprovado. O edital não atribui à instituição de vínculo o papel de executora.",
        evidencias: [
          { fonte: "Edital CAPES nº 29/2026", url: CAPES29, local: "item 7.2, I a X, p. 5", trecho: "II - residir no Brasil no momento da candidatura e durante todo o processo de seleção; […] IV - ter obtido título de doutor há pelo menos 15 (quinze) anos e ter, ao menos, 15 (quinze) anos de experiência profissional em sua área de expertise […] VI - ser docente e orientador em programa de pós-graduação reconhecido e recomendado pela CAPES, nas áreas de conhecimento descritas no presente Edital, sendo permitida a candidatura por professor aposentado" },
          { fonte: "Edital CAPES nº 29/2026", url: CAPES29, local: "item 7.2, V, p. 5", trecho: "não ter recebido ou receber bolsa ou benefício para a mesma modalidade (Cátedra no exterior) de agência pública federal nos últimos 24 (vinte e quatro) meses" },
          { fonte: "Edital CAPES nº 29/2026", url: CAPES29, local: "item 8.1, p. 5", trecho: "A proposta deverá ser apresentada, junto à CAPES pelo candidato à cátedra" },
          { fonte: "Edital CAPES nº 29/2026", url: CAPES29, local: "itens 1.1 e 14.2, p. 1 e 10", trecho: "Cada catedrático poderá indicar, após sua aprovação, 1 (um) bolsista de Pós-Doutorado e 1 (um) bolsista de Doutorado Sanduíche" },
        ],
        opcoes: opcoesTexto(),
      },
      {
        chave: "resumo_tldr", rotulo: "Em resumo (TL;DR)", campo: "resumo_tldr", conflitos: [], evidencias: [],
        nota: "O resumo do Hermes não contradiz o edital. Ele cita os valores estimados; usar o resumo não confirma valor.",
        opcoes: [{ valor: "hermes", rotulo: "Usar o resumo do Hermes" }, { valor: "ficha", rotulo: "Publicar sem resumo" }, PENDENTE],
      },
      {
        chave: "abrangencia", rotulo: "Abrangência", campo: "abrangencia", conflitos: ["A ficha registra Nacional e o Hermes propõe Internacional. As duas leituras são defensáveis e respondem a perguntas diferentes: a escolha é do curador."],
        evidencias: [
          { fonte: "Edital CAPES nº 29/2026", url: CAPES29, local: "item 7.2, I e II, p. 5", trecho: "ser brasileiro nato ou naturalizado, ou estrangeiro com autorização de residência permanente no Brasil […] residir no Brasil no momento da candidatura" },
          { fonte: "Edital CAPES nº 29/2026", url: CAPES29, local: "p. 1", trecho: "As atividades deverão ser realizadas na Universidade de Birmingham e serão financiadas pela CAPES." },
        ],
        opcoes: [
          { valor: "nacional", rotulo: "Nacional", explicacao: "Território elegível: podem se candidatar residentes em qualquer lugar do Brasil. A chamada aparece no filtro Nacional." },
          { valor: "internacional", rotulo: "Internacional", explicacao: "Cooperação e destino: a cátedra é exercida na Universidade de Birmingham. A chamada aparece no filtro Internacional." },
          PENDENTE,
        ],
      },
    ],
  },
  {
    id: "557321e6-2c8c-472b-81c3-38278e65a361", apelido: "CAPES 31/2026 · Move Africa", trilha: "publicacao",
    valores: "Até R$ 78.965.000,00 para os 100 projetos em quatro anos (item 5.1) e até R$ 10.000,00 por ano, por projeto, para manutenção (item 5.2). Não é valor por projeto. O lote não confirma valor.",
    notas: ["Restrição por papel preservada: instituição principal e associadas devem ser públicas ou privadas sem fins lucrativos (item 7.3, I e II)."],
    excecoes: [],
    pontos: [
      {
        chave: "quem_pode", rotulo: "Público elegível", campo: "quem_pode",
        conflitos: [
          "O texto novo do Hermes diz que a instituição brasileira submete a proposta. No edital, a inscrição é feita pelo proponente do projeto no Brasil, o coordenador brasileiro (item 8.2), em proposta de caráter institucional (item 7.3).",
          "O texto fala só em instituição de ensino superior. O edital admite instituição de ensino ou de pesquisa, pública ou privada sem fins lucrativos (item 7.3, I e II).",
          "O texto chama as instituições africanas de coexecutoras. O edital exige ao menos uma instituição na África (item 7.2) e não usa esse papel; nos participantes da mesma proposta, coexecutora é a associada brasileira.",
          "Os participantes aplicam a nota 4 a todos os casos, sem a alternativa do doutorado novo reconhecido pelo CNE, e classificam instituição de pesquisa como ICT, o que o edital não afirma.",
        ],
        corrigida: "Proposta de caráter institucional, inscrita na CAPES pelo coordenador brasileiro do projeto. Instituição principal: instituição brasileira de ensino ou pesquisa, pública ou privada sem fins lucrativos, com programa de doutorado integrante do projeto com nota igual ou superior a 4 na Avaliação da CAPES, ou doutorado novo já reconhecido pela Câmara de Educação Superior do CNE. Instituições associadas brasileiras: até quatro, além da principal, também de ensino ou pesquisa, públicas ou privadas sem fins lucrativos; a exigência de nota 4 é da instituição principal. A proposta deve envolver ao menos uma instituição na África e, preferencialmente, uma instituição das regiões Norte, Nordeste ou Centro-Oeste; instituições de outros países não podem integrar a proposta. Coordenador brasileiro: brasileiro nato ou naturalizado, ou estrangeiro com residência permanente no Brasil; doutor; docente ou pesquisador com vínculo empregatício permanente com a instituição principal e membro permanente do programa de pós-graduação participante; não pode estar aposentado nem ter vínculo temporário.",
        evidencias: [
          { fonte: "Edital CAPES nº 31/2026", url: CAPES31, local: "itens 7.2 e 7.2.1, p. 4", trecho: "A proposta deverá envolver ao menos 1 (uma) instituição no Brasil e 1 (uma) na África, podendo os projetos no Brasil contarem com até 4 (quatro) instituições associadas, além da principal e deverão envolver, preferencialmente, ao menos 1 (uma) instituição das regiões Norte, Nordeste ou Centro Oeste do Brasil. 7.2.1. Instituições de outros países, além do Brasil e da África, não poderão integrar a proposta." },
          { fonte: "Edital CAPES nº 31/2026", url: CAPES31, local: "item 7.3, I e II, p. 5", trecho: "Para ser Instituição Principal a instituição de ensino ou pesquisa brasileira pública ou privada sem fins lucrativos deve ter como integrantes do projeto programa(s) de pós-graduação em nível de doutorado com nota igual ou superior a 4 (quatro) na Avaliação da CAPES. Programas de doutorado novos […] poderão submeter proposta desde que tal programa já tenha sido reconhecido pela Câmara de Educação Superior do Conselho Nacional de Educação - CNE. II - As Instituições Associadas devem ser instituições de ensino ou pesquisa brasileiras públicas ou privadas sem fins lucrativos." },
          { fonte: "Edital CAPES nº 31/2026", url: CAPES31, local: "item 7.3, III, p. 5", trecho: "ser docente ou pesquisador com vínculo empregatício permanente com a instituição principal e membro permanente de programa de pós-graduação participante do projeto […] não podendo estar aposentado ou ter vínculo temporário" },
          { fonte: "Edital CAPES nº 31/2026", url: CAPES31, local: "item 8.2, p. 6", trecho: "As inscrições serão feitas junto à CAPES pelo proponente do projeto no Brasil" },
        ],
        opcoes: opcoesTexto(),
      },
      {
        chave: "resumo_tldr", rotulo: "Em resumo (TL;DR)", campo: "resumo_tldr",
        conflitos: [
          "O resumo do Hermes informa só o prazo de 31 de maio de 2027, sem dizer que as inscrições ainda não abriram: a primeira chamada vai de 03 a 31/05/2027.",
          "O resumo omite a alternativa do doutorado novo reconhecido pelo CNE e apresenta os R$ 10.000,00 anuais de manutenção ao lado do total, o que pode ser lido como valor do projeto.",
        ],
        corrigida: "O Programa CAPES Move Africa seleciona até 100 projetos conjuntos de pesquisa Brasil–África, em duas chamadas de até 50 projetos, para intercâmbio científico e mobilidade acadêmica entre instituições brasileiras de ensino ou pesquisa e instituições similares sediadas na África. A proposta é institucional e inscrita pelo coordenador brasileiro; a instituição principal deve ser pública ou privada sem fins lucrativos, com doutorado nota 4 ou superior na CAPES ou doutorado novo reconhecido pelo CNE, em parceria com ao menos uma instituição africana. As inscrições da primeira chamada ainda não estão abertas: vão de 03 a 31 de maio de 2027, até as 17h (horário de Brasília). A segunda chamada vai de 02 a 30 de março de 2028.",
        evidencias: [
          { fonte: "Edital CAPES nº 31/2026", url: CAPES31, local: "itens 1.1 e 4.1, p. 1 e 2", trecho: "seleção de até 100 (cem) projetos conjuntos de pesquisa Brasil-África […] Serão realizadas duas chamadas com seleção de até 50 projetos em cada" },
          { fonte: "Edital CAPES nº 31/2026", url: CAPES31, local: "itens 4.2 e 4.3, p. 2", trecho: "De 03 a 31 de maio de 2027, até às 17h (horário oficial de Brasília). […] De 02 a 30 de março de 2028, até às 17h (horário oficial de Brasília)." },
        ],
        opcoes: opcoesTexto(),
      },
      {
        chave: "abrangencia", rotulo: "Abrangência", campo: "abrangencia", conflitos: ["A ficha registra Nacional e o Hermes propõe Internacional. A abrangência não muda a natureza exigida da instituição executora brasileira."],
        evidencias: [{ fonte: "Edital CAPES nº 31/2026", url: CAPES31, local: "item 1.1, p. 1", trecho: "intercâmbio científico e da mobilidade acadêmica entre Instituições de Ensino Superior (IES) ou de Pesquisas brasileiras e Instituições similares sediadas na África" }],
        opcoes: [
          { valor: "internacional", rotulo: "Internacional", explicacao: "Cooperação obrigatória com ao menos uma instituição africana. A chamada aparece no filtro Internacional." },
          { valor: "nacional", rotulo: "Nacional", explicacao: "Território elegível: instituições brasileiras de qualquer estado, com preferência por Norte, Nordeste ou Centro-Oeste. A chamada aparece no filtro Nacional." },
          PENDENTE,
        ],
      },
    ],
  },
  {
    id: "3e89a4c4-205c-486c-b7dd-73bd16485081", apelido: "CONFAP 121 · MSCA Staff Exchanges 2027", trilha: "publicacao",
    valores: "Sem valor declarado pela CONFAP: o apoio é complementar, definido por cada FAP e condicionado à aprovação na chamada europeia. Nenhum valor é presumido nem confirmado.",
    notas: ["A FAPES (ES) aderiu à chamada. As regras locais da FAPES não constam desta chamada e não são presumidas.", "Não há garantia de auxílio individual pela FAPES: o apoio depende das regras da FAP e da aprovação do consórcio."],
    excecoes: [],
    pontos: [
      {
        chave: "prazo", rotulo: "Prazo", campo: "prazo_submissao",
        conflitos: [
          "A proposta de prazo e o resumo do Hermes dizem 14/04/2027. A página da CONFAP informa 13/04/2027, e a chamada europeia fecha em 13/04/2027, às 17h (CEST), que são 12h de Brasília.",
          "O 14/04 vem do instante gravado na rodada (14/04/2027, 02:59 UTC), que corresponde a 13/04/2027, 23h59 de Brasília: é a data correta com horário que não é o europeu.",
        ],
        evidencias: [
          { fonte: "CONFAP, edital 121", url: CONFAP121, local: "Cronograma", trecho: "Prazo para submissão de propostas: 13 de abril de 2027." },
          { fonte: "Comissão Europeia, MSCA Staff Exchanges", url: MSCA, local: "Deadlines", trecho: "The 2027 call will close on 13 April 2027, 17.00, CEST." },
        ],
        nota: "O lote não grava datas de rodada. Ajustar o horário da rodada para 12h de Brasília é uma alteração individual da ficha, fora desta prévia.",
        opcoes: [
          { valor: "europeu", rotulo: "Exibir 13/04/2027, 17h (CEST), 12h de Brasília, como prazo da chamada europeia", explicacao: "O prazo local fica como \"a consultar na FAP\". A data 14/04 sai do resumo." },
          PENDENTE,
        ],
      },
      {
        chave: "quem_pode", rotulo: "Público elegível", campo: "quem_pode",
        conflitos: [
          "O texto novo do Hermes diz que o consórcio tem pelo menos uma instituição brasileira e parceiros europeus. A regra europeia é de ao menos três organizações em três países diferentes, duas delas em Estados-Membros da UE ou países associados.",
          "O texto diz que instituições brasileiras atuam como executoras. Os participantes da mesma proposta registram o parceiro do Brasil apenas como parceiro associado, que não pode coordenar.",
          "Os participantes registram pesquisador proponente com participação direta. A proposta é do consórcio; o apoio da FAP é complementar e condicionado à aprovação na chamada europeia.",
        ],
        corrigida: "A proposta é apresentada por um consórcio internacional no portal da Comissão Europeia: ao menos três organizações em três países diferentes, duas delas em Estados-Membros da União Europeia ou países associados ao Horizonte Europa. Instituições brasileiras participam como parceiras associadas e não podem coordenar a proposta. Pesquisadores e instituições do Brasil podem pedir apoio complementar à FAP do seu estado, entre as que aderiram à chamada, conforme as regras de cada FAP e condicionado à aprovação do projeto na chamada europeia. A FAPES (ES) aderiu; suas regras locais não constam desta chamada. Os candidatos do Brasil devem consultar a respectiva FAP para verificar sua elegibilidade.",
        evidencias: [
          { fonte: "Comissão Europeia, MSCA Staff Exchanges", url: MSCA, local: "Who can apply", trecho: "at least three organisations in three different countries, two of which need to be located in a different EU Member State or Horizon Europe Associated Country" },
          { fonte: "CONFAP, edital 121", url: CONFAP121, local: "Fomento complementar de agências brasileiras", trecho: "O Brasil não é elegível ao financiamento da União Europeia no âmbito desta chamada. No entanto, pesquisadores e instituições brasileiras podem solicitar apoio complementar às Fundações Estaduais de Amparo à Pesquisa (FAPs) que apoiam a iniciativa. […] 07. FAPES (Espírito Santo)" },
          { fonte: "CONFAP, edital 121", url: CONFAP121, local: "Cronograma", trecho: "Esclarecimentos específicos sobre questões de elegibilidade e regras adicionais para participação e submissão devem ser direcionados às respectivas FAPs participantes." },
          { fonte: "Chamada CONFAP (PDF em português), trecho coletado pelo Hermes", url: "https://news.confap.org.br/wp-content/uploads/2026/12/Chamada-Marie-Sklodowska-Curie-Intercambio-de-Pessoal-2027-Portugues.pdf", local: "Proponentes Elegíveis", trecho: "Parceiros do Brasil não podem ser coordenadores das propostas MSCA SE, uma vez que não são automaticamente elegíveis para receber financiamento da UE" },
        ],
        opcoes: opcoesTexto(),
      },
      {
        chave: "resumo_tldr", rotulo: "Em resumo (TL;DR)", campo: "resumo_tldr",
        conflitos: ["O resumo do Hermes termina com \"O prazo de submissão é 14 de abril de 2027\". A data oficial é 13/04/2027."],
        corrigida: "O Conselho Nacional das Fundações Estaduais de Amparo à Pesquisa (CONFAP) apoia a Chamada de Intercâmbio de Pessoal 2027 (Staff Exchanges 2027) das Ações Marie Skłodowska-Curie (MSCA) do Horizonte Europa, convidando pesquisadores e instituições brasileiras a participarem de redes internacionais de intercâmbio de pessoal. Os candidatos do Brasil devem consultar a respectiva Fundação Estadual de Amparo à Pesquisa (FAP) para verificar sua elegibilidade. O apoio financeiro é concedido pelas FAPs participantes, condicionado à aprovação do projeto na chamada europeia. O prazo da chamada europeia é 13 de abril de 2027, às 17h (CEST), 12h de Brasília; o prazo local deve ser consultado na FAP.",
        evidencias: [{ fonte: "Comissão Europeia, MSCA Staff Exchanges", url: MSCA, local: "Deadlines", trecho: "The 2027 call will close on 13 April 2027, 17.00, CEST." }],
        opcoes: opcoesTexto(),
      },
      {
        chave: "abrangencia", rotulo: "Abrangência", campo: "abrangencia", conflitos: [],
        evidencias: [{ fonte: "Proposta do Hermes, chamada CONFAP", url: CONFAP121, local: "trecho coletado", trecho: "um consórcio elegível de instituições, que inclua parceiros do Brasil, deve submeter uma proposta MSCA SE, no prazo previsto pela chamada, no Portal de Financiamento e Licitações da Comissão Europeia" }],
        opcoes: [{ valor: "internacional", rotulo: "Internacional", explicacao: "Pelo consórcio internacional. O apoio brasileiro continua restrito aos estados das FAPs que aderiram." }, PENDENTE],
      },
    ],
  },
  ...([
    ["7b56f92f-5eab-4f26-8665-472b368c87be", "CAPES 5/2026", [], []],
    ["c460e747-a42e-4454-84b5-ff116f6a2630", "CAPES 16/2026 · Programa Aurora", [
      { chave: "hora", texto: "O horário de encerramento do último ciclo não está comprovado no documento. A tela mostra só a data, sem horário artificial." },
      { chave: "prazo-hermes", texto: "A proposta de prazo do Hermes (05/06/2026) é a data de início do ciclo, não o encerramento registrado na rodada. Nenhuma data é alterada." },
    ], ["Sem novos ciclos: a observação da rodada registra o encerramento por esgotamento orçamentário."]],
    ["d0b62b54-abc2-4255-a68c-671986fef592", "CAPES 17/2026 · CAPES-AUGM", [], []],
    ["7443f719-6734-47f3-9a99-437a1c03175f", "CAPES 18/2026 · Cátedra Maison du Brésil", [], []],
    ["74185212-705e-480a-b390-c5a245d471a8", "CAPES 21/2026 · Rede Nordeste", [
      { chave: "retificacao", documentoAusente: "2935908", texto: "A alteração do edital (SEI 2935908), que prorrogou o prazo para 14/12/2026, ainda não está cadastrada entre os documentos da ficha. O documento foi localizado, mas não é cadastrado por esta prévia.",
        evidencias: [{ fonte: "Edital CAPES nº 21/2026, Alteração (SEI 2935908)", url: CAPES21_ALT, local: "item 5, Leia-se, p. 2", trecho: "Data limite para submissão das propostas. Até 14 de dezembro de 2026." }] },
      { chave: "abrangencia", texto: "A ficha registra abrangência Nacional, mas a chamada é restrita à Região Nordeste. O vocabulário atual (estadual, nacional, internacional) não tem opção regional: o correto é deixar o campo sem valor, com o motivo registrado, e não Nacional. A correção é individual, na ficha; a retirada da fila não altera a ficha." },
    ], []],
    ["9bf9ce3b-dc85-4902-ba0d-14026ac93026", "FAPES · FOREST 2026 (diretriz do ES)", [], ["A segunda etapa (propostas completas, 02/06/2027) é restrita às pré-propostas aceitas: não é nova inscrição.", "Oportunidade única com a CONFAP 119, que já está no acompanhamento confirmado."]],
    ["939d9c6a-520c-4897-9f2d-3a52cc9889f0", "FAPES 28/2026 · Elas Inovam", [], ["O ciclo 2 (12/01 a 04/02/2028) é restrito às contratadas no ciclo 1: não é nova inscrição."]],
  ] as [string, string, ExcecaoDossie[], string[]][]).map(([id, apelido, excecoes, notas]): DossieEdital => ({
    id, apelido, trilha: "acompanhamento", pontos: [RETIRADA], excecoes, notas, valores: "Valores não são tratados pela retirada: o que estiver na ficha permanece como está, sem confirmação.",
  })),
  {
    id: "f26028a6-07e8-48cb-9bbb-930bc924e86d", apelido: "FAPES · Brasil–Illinois 2026 (diretriz do ES)", trilha: "ajuste",
    valores: "US$ 20.000,00 por projeto, no máximo, e US$ 40.000,00 no total (item 2.1). O valor é em dólar: nenhum valor em reais é inferido nem confirmado.",
    notas: ["A ficha continua como rascunho em julgamento: o ajuste de texto não publica nem muda a situação.", "A ficha não tem rodada registrada. A diretriz informa o encerramento das submissões em 26/05/2026, às 23:59 (horário de Brasília)."],
    excecoes: [],
    pontos: [
      {
        chave: "quem_pode", rotulo: "Público elegível", campo: "quem_pode", conflitos: [],
        nota: "A ficha traz o texto em inglês da chamada. A proposta em português reproduz os itens 2.1 e 3.1 da diretriz da FAPES.",
        evidencias: [
          { fonte: "Diretrizes específicas da FAPES, Brasillinois 2026", url: ILLINOIS, local: "item 3.1, p. 2", trecho: "O proponente deve atender todos os critérios de elegibilidade dispostos na Chamada CONFAP - Brasillinois 2026, bem como os requisitos da Instrução de Serviços Nº 082/2025 da FAPES." },
          { fonte: "Diretrizes específicas da FAPES, Brasillinois 2026", url: ILLINOIS, local: "item 2.1, p. 1", trecho: "A FAPES apoiará até 02 (dois) projetos selecionados com participação de pesquisadores do Espírito Santo" },
        ],
        opcoes: [{ valor: "hermes", rotulo: "Substituir o texto em inglês pela redação em português da diretriz" }, { valor: "ficha", rotulo: "Manter o texto em inglês" }, PENDENTE],
      },
      {
        chave: "resumo_tldr", rotulo: "Em resumo (TL;DR)", campo: "resumo_tldr",
        conflitos: [
          "O resumo novo do Hermes diz \"no prazo registrado na ficha\", mas a ficha não tem rodada registrada e a chamada está em julgamento.",
          "O resumo diz que a submissão é feita pelo sistema da universidade parceira. A diretriz manda submeter em inglês na plataforma do CONFAP e na do Brasillinois (item 4.1).",
          "O resumo exige pesquisador vinculado a instituição sediada no Espírito Santo. A diretriz fala em participação de pesquisadores do Espírito Santo (item 2.1) e remete aos critérios da chamada e à Instrução de Serviços nº 082/2025 (item 3.1).",
          "O resumo informa US$ 20.000,00 por projeto sem dizer que é o valor máximo.",
        ],
        corrigida: "A Chamada CONFAP – Brasillinois 2026 apoia a cooperação em pesquisa entre pesquisadores do Brasil e o Sistema de Universidades de Illinois (EUA), por meio de pesquisas colaborativas e mobilidade acadêmica, nas áreas de clima, sustentabilidade e agricultura, e de saúde pública e medicina. A FAPES apoia até dois projetos com participação de pesquisadores do Espírito Santo, no valor máximo de US$ 20.000,00 cada, para custeio e mobilidade, com vigência de até 24 meses. O proponente deve atender aos critérios da chamada e à Instrução de Serviços nº 082/2025 da FAPES. As submissões se encerraram em 26/05/2026 e a chamada está em julgamento.",
        evidencias: [
          { fonte: "Diretrizes específicas da FAPES, Brasillinois 2026", url: ILLINOIS, local: "itens 1.1 e 1.2, p. 1", trecho: "promover a cooperação em pesquisa sustentável e multilateral entre pesquisadores do Brasil em conjunto com o Sistema de Universidades de Illinois, por meio do fomento a pesquisas colaborativas e mobilidade acadêmica" },
          { fonte: "Diretrizes específicas da FAPES, Brasillinois 2026", url: ILLINOIS, local: "itens 2.1 e 2.3, p. 1", trecho: "no valor máximo de US$ 20,000.00 (vinte mil dólares) cada, totalizando US$ 40,000.00 (quarenta mil dólares) […] Cada projeto selecionado terá vigência de até 24 (vinte e quatro) meses" },
          { fonte: "Diretrizes específicas da FAPES, Brasillinois 2026", url: ILLINOIS, local: "itens 4.1 e 4.5, p. 2", trecho: "As propostas devem ser submetidas em inglês na plataforma do CONFAP […] e do Brasillinois […] Encerramento das submissões das propostas: 26/05/2026 (terça-feira) às 23:59 (horário de Brasília)" },
        ],
        opcoes: opcoesTexto(),
      },
    ],
  },
];

/** Registros que o lote nunca toca, registrados como exceção para o curador. */
export const EXCECOES_REGISTRADAS = [{
  id: "284bf0e3-05ca-4ec8-8ad7-22e1c95aeaa9", titulo: "CONFAP 107 · Chamada CONFAP–Brasillinois 2026 (arquivado)",
  texto: "O Hermes gravou em 25/12/2026, às 10:21 UTC, uma proposta de resumo neste registro arquivado. Ela não é tocada nem apagada, não entra em nenhuma seleção ou publicação e não é usada como fonte da ficha da FAPES.",
}];

// ---------------------------------------------------------------- leitura das propostas

export interface ParticipanteLegivel { titulo: string; estado: string; restritivo: boolean; forma: string | null; condicao: string | null; descricao: string | null }
export interface PropostaLegivel {
  linhaId: string; criadaEm: string | null; status: string; /** Texto do Hermes, sem JSON. */ texto: string | null; participantes: ParticipanteLegivel[];
  observacao: string | null; anterior: string | null; complemento: string | null; evidencia: string; url: string | null; estruturada: boolean;
}
const FORMA: Record<string, string> = { direta: "Participação direta", condicionada: "Participação condicionada" };
const ABRANGENCIA: Record<string, string> = { estadual: "Estadual", nacional: "Nacional", internacional: "Internacional" };
const txt = (v: unknown) => typeof v === "string" && v.trim() ? v.trim() : null;
/** Proposta em linguagem legível: texto, participantes e papéis. JSON bruto nunca chega à tela. */
export function propostaLegivel(l: LinhaFicha | null | undefined): PropostaLegivel | null {
  if (!l) return null;
  const d = dadosDaLinha(l), lista = Array.isArray(d?.participantes) ? d!.participantes as Record<string, unknown>[] : [];
  const participantes = lista.filter(p => p && typeof p === "object").map((p): ParticipanteLegivel => {
    const tipo = String(p.tipo_participante ?? ""), natureza = String(p.natureza ?? ""), estado = String(p.estado ?? "");
    const partes = [ROTULO_TIPO[tipo as keyof typeof ROTULO_TIPO] ?? "Participante", ROTULO_PAPEL[String(p.papel) as keyof typeof ROTULO_PAPEL] ?? "papel não informado"];
    if (!(tipo === "pesquisador" && natureza === "nao_informado")) partes.push(ROTULO_NATUREZA[natureza as keyof typeof ROTULO_NATUREZA] ?? "Natureza não especificada");
    return { titulo: partes.join(", "), estado: ROTULO_ESTADO[estado as keyof typeof ROTULO_ESTADO] ?? "Estado não informado", restritivo: ["proibido", "incompativel_juridicamente", "conflito_documental"].includes(estado),
      forma: FORMA[String(p.forma)] ?? null, condicao: txt(p.condicao), descricao: txt(p.descricao) };
  });
  const texto = d ? textoLegivel(l.valor) : txt(l.valor);
  return {
    linhaId: l.id, criadaEm: l.created_at, status: l.status, texto: texto || null, participantes, observacao: txt(d?.observacao),
    anterior: txt(d?.valor_anterior) ?? txt(d?.valor_anterior_texto), complemento: txt(d?.informacao_complementar) ?? txt(d?.restricao_regional) ?? txt(d?.motivo_lacuna),
    evidencia: txt(d?.evidencia) ?? trechoLegivel(l.trecho_origem), url: l.url_origem, estruturada: participantes.length > 0,
  };
}

// ---------------------------------------------------------------- cronograma

export interface RodadaLote { id?: string; edital_id: string; ordem: number; abertura: string | null; prazo_fim: string | null; resultado_em?: string | null; observacao?: string | null; texto_original?: string | null }
export interface EtapaCronograma { ordem: number; inicio: string | null; fim: string | null; /** Só quando o documento declara o horário. */ hora: string | null; estado: "encerrada" | "aberta" | "futura" | "sem_data"; observacao: string | null }
/** Horário declarado na fonte, com o fuso de origem. O instante gravado (23h59 presumido) nunca vira horário na tela. */
export function horaDeclarada(r: Pick<RodadaLote, "observacao" | "texto_original">): string | null {
  const t = `${r.observacao ?? ""} ${r.texto_original ?? ""}`;
  if (/hora(?: de encerramento)? n[ãa]o declarada/i.test(t)) return null;
  const m = /(?:às|as)\s*(\d{1,2})\s*(?:h\s*(\d{2})?|:(\d{2}))(?!\d)/i.exec(t);
  if (!m) return null;
  const min = m[2] ?? m[3], fuso = /\bCEST\b/.test(t) ? "CEST" : /\bCET\b/.test(t) ? "CET" : /Bras[ií]lia/i.test(t) ? "horário de Brasília" : "fuso não declarado";
  return `${Number(m[1])}h${min && min !== "00" ? min : ""} (${fuso})`;
}
export function cronogramaDoEdital(rodadas: RodadaLote[], agora = Date.now()): EtapaCronograma[] {
  const t = (v: string | null | undefined) => v ? new Date(v).getTime() : null;
  return [...rodadas].sort((a, b) => a.ordem - b.ordem).map(r => {
    const ini = t(r.abertura), fim = t(r.prazo_fim);
    return { ordem: r.ordem, inicio: r.abertura ? fmtData(r.abertura) : null, fim: r.prazo_fim ? fmtData(r.prazo_fim) : null, hora: r.prazo_fim ? horaDeclarada(r) : null,
      estado: fim != null && fim < agora ? "encerrada" : ini != null && ini > agora ? "futura" : fim != null || ini != null ? "aberta" : "sem_data", observacao: txt(r.observacao) };
  });
}
export type SituacaoInscricao = "aberta" | "futura" | "encerrada" | "sem_rodada";
/** Rodada futura nunca conta como aberta (contrato v2.2). */
export function situacaoDeInscricao(c: EtapaCronograma[]): SituacaoInscricao {
  if (c.some(e => e.estado === "aberta")) return "aberta";
  if (c.some(e => e.estado === "futura")) return "futura";
  return c.some(e => e.estado === "encerrada") ? "encerrada" : "sem_rodada";
}

// ---------------------------------------------------------------- montagem

export interface DocLote { edital_id: string; rotulo: string; url: string }
export interface PontoVivo extends PontoDossie { atual: string; hermes: PropostaLegivel | null; hermesExibicao: string | null }
export interface ItemProximo {
  dossie: DossieEdital; edital: EditalRow | null; /** Fora do lote: publicado, arquivado, em acompanhamento confirmado ou ausente. */ excluido: string | null;
  trilha: Trilha; situacao: SituacaoInscricao; cronograma: EtapaCronograma[]; pontos: PontoVivo[]; excecoes: ExcecaoDossie[];
  /** Impedem a decisão principal do item, com o motivo. */ bloqueios: string[]; analise: Omit<AnaliseLote, "grupo" | "vinculos"> | null;
}
export interface ProximoLote { itens: ItemProximo[]; /** Pendências operacionais lidas agora: rascunhos fora do acompanhamento confirmado. */ filaAtual: number }

const ROTULO_SITUACAO: Record<SituacaoInscricao, string> = { aberta: "Inscrições abertas", futura: "Chamada anunciada: inscrições ainda não abertas", encerrada: "Inscrições encerradas", sem_rodada: "Sem rodada registrada" };
export const rotuloSituacao = (i: Pick<ItemProximo, "situacao" | "cronograma">) => {
  const f = i.cronograma.find(e => e.estado === "futura");
  return i.situacao === "futura" && f?.inicio ? `Chamada anunciada: inscrições de ${f.inicio} a ${f.fim ?? "data a divulgar"}` : ROTULO_SITUACAO[i.situacao];
};

export function montarProximoLote(editais: EditalRow[], linhasPorEdital: Record<string, LinhaFicha[]>, rodadas: RodadaLote[], docs: DocLote[], agora = Date.now()): ProximoLote {
  const itens = DOSSIE.map((dossie): ItemProximo => {
    const edital = editais.find(e => e.id === dossie.id) ?? null;
    const doEdital = rodadas.filter(r => r.edital_id === dossie.id);
    const cronograma = cronogramaDoEdital(doEdital.length ? doEdital : (edital?.oe_rodada ?? []).map(r => ({ ...r, edital_id: dossie.id })), agora);
    const situacao = situacaoDeInscricao(cronograma);
    const excluido = !edital ? "Registro não encontrado na leitura atual."
      : !NA_FILA.includes(edital.status_curadoria) ? `Fora do lote: o registro está ${edital.status_curadoria === "publicado" ? "publicado" : "arquivado"} e não é reaberto nem alterado.`
      : acompanhamentoConfirmado(edital) ? "Fora do lote: acompanhamento confirmado." : null;
    const linhas = linhasPorEdital[dossie.id] ?? [], { vigentes } = separarVigentes(linhas);
    const bloqueios: string[] = [];
    let trilha: Trilha = dossie.trilha;
    if (dossie.trilha === "publicacao" && situacao === "futura") {
      trilha = "planejamento";
      bloqueios.push("O portal atual mostraria esta chamada como Aberta desde já: a situação \"abre em\" só existe na prévia do contrato v2.2, e criá-la exige mudança de estrutura. Até lá, a chamada fica em planejamento, fora da publicação.");
    }
    if (dossie.trilha === "acompanhamento") {
      const vivas = cronograma.filter(e => e.estado === "aberta" || e.estado === "futura");
      if (vivas.length) bloqueios.push(`Há rodada de inscrição em andamento ou futura (${vivas.map(e => e.fim ?? e.inicio).join(", ")}): a chamada não pode sair das novas inscrições.`);
      else if (!cronograma.some(e => e.estado === "encerrada")) bloqueios.push("Sem prazo registrado para validar: a chamada não pode sair das novas inscrições.");
    }
    const pontos = dossie.pontos.map((p): PontoVivo => {
      const linha = p.campo ? vigentes.find(l => l.campo === p.campo) ?? null : null, hermes = propostaLegivel(linha);
      const vig = cronograma.find(e => e.estado === "aberta") ?? cronograma.find(e => e.estado === "futura") ?? cronograma[cronograma.length - 1];
      const atual = !edital ? "" : p.campo === "abrangencia" ? ABRANGENCIA[edital.abrangencia ?? ""] ?? "A definir"
        : p.campo === "prazo_submissao" ? (vig?.fim ? `${vig.fim}${vig.hora ? `, ${vig.hora}` : ", horário não declarado na fonte"}` : "Sem rodada registrada")
        : p.campo ? (edital[p.campo] ?? "").trim() || "Campo vazio na ficha." : rotuloSituacao({ situacao, cronograma });
      const exib = !hermes ? null : p.campo === "abrangencia" ? ABRANGENCIA[hermes.texto ?? ""] ?? (hermes.texto || "Sem valor: fora do vocabulário atual")
        : p.campo === "prazo_submissao" && /^\d{4}-\d{2}-\d{2}$/.test(hermes.texto ?? "") ? hermes.texto!.split("-").reverse().join("/") : hermes.texto;
      return { ...p, atual, hermes, hermesExibicao: exib };
    });
    const excecoes = dossie.excecoes.filter(x => !x.documentoAusente || !docs.some(d => d.edital_id === dossie.id && d.url.includes(x.documentoAusente!)));
    return { dossie, edital, excluido, trilha, situacao, cronograma, pontos, excecoes, bloqueios, analise: edital && !excluido ? analisarEdital(edital, linhas, agora) : null };
  });
  return { itens, filaAtual: editais.filter(e => NA_FILA.includes(e.status_curadoria) && !acompanhamentoConfirmado(e)).length };
}

// ---------------------------------------------------------------- decisões de sessão e simulação

/** Só nesta tela: editalId → ponto → opção escolhida. Nunca é gravado. */
export type DecisoesLote = Record<string, Record<string, string>>;
/** Exceções que o curador declarou ter visto: editalId → chaves. */
export type CienciasLote = Record<string, string[]>;
export type Destino = "publicaria" | "acompanharia" | "ajustaria" | "fila" | "fora";

export function avaliarItem(i: ItemProximo, decisoes: DecisoesLote = {}, ciencias: CienciasLote = {}): { destino: Destino; faltas: string[] } {
  if (i.excluido) return { destino: "fora", faltas: [i.excluido] };
  const d = decisoes[i.dossie.id] ?? {}, c = ciencias[i.dossie.id] ?? [], faltas = [...i.bloqueios];
  for (const p of i.pontos) {
    const o = p.opcoes.find(x => x.valor === d[p.chave]);
    if (!o || o.indisponivel) faltas.push(`${p.rotulo}: sem decisão.`);
    else if (o.adia) faltas.push(`${p.rotulo}: deixado pendente.`);
  }
  for (const x of i.excecoes) if (!c.includes(x.chave)) faltas.push("Há exceção sem ciência do curador.");
  if (faltas.length) return { destino: "fila", faltas: [...new Set(faltas)] };
  return { destino: i.trilha === "publicacao" ? "publicaria" : i.trilha === "acompanhamento" ? "acompanharia" : i.trilha === "ajuste" ? "ajustaria" : "fila", faltas: [] };
}

export interface Simulacao { filaAtual: number; publicariam: number; acompanhariam: number; ajustariam: number; filaSimulada: number; /** Menor fila possível com este lote, dadas as travas atuais. */ filaMinima: number }
/** Conta o que aconteceria após um aceite futuro. É uma simulação: o banco não muda. */
export function simularAceite(lote: ProximoLote, decisoes: DecisoesLote = {}, ciencias: CienciasLote = {}): Simulacao {
  const destinos = lote.itens.map(i => avaliarItem(i, decisoes, ciencias).destino);
  const n = (x: Destino) => destinos.filter(d => d === x).length;
  const saem = n("publicaria") + n("acompanharia");
  const possiveis = lote.itens.filter(i => !i.excluido && !i.bloqueios.length && (i.trilha === "publicacao" || i.trilha === "acompanhamento")).length;
  return { filaAtual: lote.filaAtual, publicariam: n("publicaria"), acompanhariam: n("acompanharia"), ajustariam: n("ajustaria"), filaSimulada: lote.filaAtual - saem, filaMinima: lote.filaAtual - possiveis };
}

/** Valor que a decisão levaria ao campo; null quando a ficha não muda. */
export function valorDecidido(p: PontoVivo, escolha: string | undefined): string | null {
  if (!escolha || !p.campo || p.campo === "prazo_submissao") return null;
  if (escolha === "corrigida") return p.corrigida ?? null;
  if (escolha === "hermes") return p.hermes?.texto ?? null;
  if (p.campo === "abrangencia" && escolha in ABRANGENCIA) return escolha;
  return null;
}
export interface AlteracaoPrevista { campo: string; de: string; para: string }
const ROTULO_CAMPO: Record<string, string> = { quem_pode: "Público elegível", resumo_tldr: "Em resumo (TL;DR)", abrangencia: "Abrangência", restricao_ies: "Restrição para IES", objetivo: "Objetivo", recursos: "Recursos", requisitos_ies: "Da Instituição de Ensino Superior", contrapartida: "Contrapartida" };
/** O que um aceite futuro alteraria na ficha. Lista para conferência: a prévia não executa nada disto. */
export function alteracoesPrevistas(i: ItemProximo, decisoes: DecisoesLote = {}): AlteracaoPrevista[] {
  if (!i.edital || i.excluido || i.trilha === "acompanhamento") return [];
  const d = decisoes[i.dossie.id] ?? {}, lista: AlteracaoPrevista[] = [], decididos = new Set<string>();
  const rot = (campo: string, v: string) => campo === "abrangencia" ? ABRANGENCIA[v] ?? v : campo === "restricao_ies" ? ROTULO_RESTRICAO[v] ?? v : v;
  for (const p of i.pontos) {
    if (p.campo) decididos.add(p.campo);
    const v = valorDecidido(p, d[p.chave]);
    if (v && p.campo && rot(p.campo, v) !== p.atual) lista.push({ campo: p.rotulo, de: p.atual, para: rot(p.campo, v) });
  }
  // Demais campos seguem a regra normal do lote: só sugestão válida em campo vazio. Valor, datas de rodada e classificações por papel nunca entram.
  if (i.trilha === "publicacao" && i.analise) for (const [campo, v] of Object.entries(i.analise.campos))
    if (!decididos.has(campo) && v) lista.push({ campo: ROTULO_CAMPO[campo] ?? campo, de: "Campo vazio na ficha.", para: rot(campo, v) });
  return lista;
}
