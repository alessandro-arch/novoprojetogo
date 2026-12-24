// DADOS DE EXEMPLO da prévia do contrato v2.2. Nada aqui vem do banco nem é gravado nele.
// Os casos imitam os cenários do contrato (seções 11 e 12); textos e endereços são ilustrativos.
import type { DocumentoOficial, Elegibilidade, Evidencia, FichaV21, LinhaRodada, PropostaExtracao } from "@/lib/operon-v21";

const CURADORA = "Curadoria (exemplo)";
// Vedação DECLARADA: o próprio edital escreve "pública ou privada sem fins lucrativos" (contrato 12.4).
const CAPES_TRECHO = "Para ser Instituição Principal a instituição de ensino ou pesquisa brasileira pública ou privada sem fins lucrativos deve ter como integrantes do projeto programa(s) de pós-graduação em nível de doutorado com nota igual ou superior a 4 (quatro) na Avaliação da CAPES.";
const doc = (id: string, tipo: string, rotulo: string, versao = 1): DocumentoOficial =>
  ({ id, tipo, rotulo, url: `https://exemplo.invalid/documentos/${id}.pdf`, versao, substituido: false });
const ev = (id: string, elegibilidade_id: string, documento_id: string, item: string, pagina: string, trecho: string, divergente = false): Evidencia =>
  ({ id, elegibilidade_id, documento_id, versao: "1", item, pagina, url: null, trecho, divergente });
const eleg = (l: Partial<Elegibilidade> & Pick<Elegibilidade, "id" | "edital_id" | "tipo_participante" | "papel" | "natureza" | "estado">, confirmado = true): Elegibilidade =>
  ({ forma: null, condicao: null, territorio: null, evidencias: [], ...l, status: confirmado ? "confirmado" : "proposto",
     confirmado_por: confirmado ? CURADORA : null, confirmado_em: confirmado ? "2026-12-20T14:00:00Z" : null });
const rodada = (r: Partial<LinhaRodada> & Pick<LinhaRodada, "id" | "edital_id" | "ordem">): LinhaRodada => ({ abertura: null, prazo_fim: null, ...r });
const proposta = (p: Partial<PropostaExtracao> & Pick<PropostaExtracao, "id" | "edital_id" | "campo" | "valor" | "trecho_origem" | "documento_id">): PropostaExtracao =>
  ({ url_origem: null, pagina: null, confianca: "alta", status: "pendente", ...p });
const base = { resumo_tldr: null, objetivo: null, quem_pode: null, recursos: null, requisitos_ies: null, areas: [] as string[], historico: [], propostas: [] as PropostaExtracao[], elegibilidade: [] as Elegibilidade[] };

export const FICHAS_EXEMPLO: FichaV21[] = [
  {
    ...base, id: "ex-fapes-01", titulo: "TCC Empreendedor Inovador", numero: "01", ano: 2026,
    fonte: { slug: "fapes", nome: "FAPES", esfera: "estadual", uf: "ES" }, situacao: "aberto", status_curadoria: "em_revisao",
    abrangencia: "estadual", restricao_ies: "outra", url_oficial: "https://exemplo.invalid/fapes-01-2026",
    requisitos_ies: "Pendência: item 6.4 e Anexo IV divergem sobre instituições com fins lucrativos.",
    resumo_tldr: "Apoio a trabalhos de conclusão de curso com foco em empreendedorismo inovador.",
    objetivo: "Estimular a transformação de trabalhos de conclusão de curso em negócios inovadores no Espírito Santo.",
    quem_pode: "Professor orientador vinculado a IES no ES, com aluno de graduação bolsista.",
    recursos: "R$ 1.600.000,00 no total, em três chamadas. Até R$ 11.000,00 por proposta.", areas: ["Empreendedorismo", "Inovação"],
    valor_total_reais: 1600000, valor_tipo: "total", valor_confirmado_em: "2026-12-10T12:00:00Z",
    documentos: [doc("fapes01-edital", "edital", "Edital FAPES 01/2026"), doc("fapes01-anexo4", "anexo", "Anexo IV, Termo de Outorga")],
    rodadas: [
      rodada({ id: "fapes01-r1", edital_id: "ex-fapes-01", ordem: 1, abertura: "2026-08-01T12:00:00Z", prazo_fim: "2026-10-30T20:59:00Z", data_oficial: "2026-10-30", hora_declarada: "17h59", fuso_original: "horário de Brasília", prazo_estado: "confirmado", valor_reais: 800000 }),
      rodada({ id: "fapes01-r1-res", edital_id: "ex-fapes-01", ordem: 11, rodada_id: "fapes01-r1", etapa: "resultado_final", data_oficial: "2026-12-15", prazo_estado: "desconhecido" }),
      rodada({ id: "fapes01-r2", edital_id: "ex-fapes-01", ordem: 2, abertura: "2026-11-15T12:00:00Z", prazo_fim: "2027-02-26T20:59:00Z", data_oficial: "2027-02-26", hora_declarada: "17h59", fuso_original: "horário de Brasília", prazo_estado: "confirmado", valor_reais: 400000 }),
      rodada({ id: "fapes01-r2-rec", edital_id: "ex-fapes-01", ordem: 12, rodada_id: "fapes01-r2", etapa: "recurso", data_oficial: "2027-03-20", prazo_estado: "desconhecido" }),
      rodada({ id: "fapes01-r2-res", edital_id: "ex-fapes-01", ordem: 13, rodada_id: "fapes01-r2", etapa: "resultado_final", data_oficial: "2027-04-10", prazo_estado: "desconhecido" }),
      rodada({ id: "fapes01-r3", edital_id: "ex-fapes-01", ordem: 3, abertura: "2027-04-01T12:00:00Z", prazo_fim: "2027-06-30T20:59:00Z", data_oficial: "2027-06-30", hora_declarada: "17h59", fuso_original: "horário de Brasília", prazo_estado: "confirmado", valor_reais: 400000 }),
      rodada({ id: "fapes01-r3-con", edital_id: "ex-fapes-01", ordem: 14, rodada_id: "fapes01-r3", etapa: "contratacao", data_oficial: "2027-09-01", prazo_estado: "desconhecido" }),
    ],
    elegibilidade: [
      eleg({ id: "fapes01-g1", edital_id: "ex-fapes-01", tipo_participante: "ies", papel: "proponente", natureza: "publica", estado: "permitido", forma: "direta", territorio: "ES",
        evidencias: [ev("fapes01-e1", "fapes01-g1", "fapes01-edital", "6.4", "5", "Poderão participar docentes vinculados a IES pública ou privada, com sede no Estado do Espírito Santo.")] }),
      eleg({ id: "fapes01-g2", edital_id: "ex-fapes-01", tipo_participante: "ies", papel: "proponente", natureza: "privada_sem_fins_lucrativos", estado: "permitido", forma: "direta", territorio: "ES",
        evidencias: [ev("fapes01-e2", "fapes01-g2", "fapes01-anexo4", "Cláusula Quarta, XVII", "3", "A instituição executora deverá ser pública ou privada sem fins lucrativos.")] }, false),
      eleg({ id: "fapes01-g3", edital_id: "ex-fapes-01", tipo_participante: "ies", papel: "proponente", natureza: "privada_com_fins_lucrativos", estado: "conflito_documental", forma: "condicionada", condicao: "Vínculo com IES sediada no ES", territorio: "ES",
        evidencias: [
          ev("fapes01-e3", "fapes01-g3", "fapes01-edital", "6.4", "5", "Poderão participar docentes vinculados a IES pública ou privada, com sede no Estado do Espírito Santo.", true),
          ev("fapes01-e4", "fapes01-g3", "fapes01-anexo4", "Cláusula Quarta, XVII", "3", "A instituição executora deverá ser pública ou privada sem fins lucrativos.", true),
        ] }, false),
      eleg({ id: "fapes01-g4", edital_id: "ex-fapes-01", tipo_participante: "pesquisador", papel: "proponente", natureza: "nao_aplicavel", estado: "condicionado", forma: "condicionada",
        condicao: "Residir no ES ou em município limítrofe; currículo Lattes atualizado há menos de 6 meses.", territorio: "ES",
        evidencias: [ev("fapes01-e5", "fapes01-g4", "fapes01-edital", "6.1", "4", "O proponente deverá residir no Estado do Espírito Santo ou em municípios limítrofes e manter currículo atualizado na Plataforma Lattes.")] }),
    ],
    propostas: [
      proposta({ id: "fapes01-p1", edital_id: "ex-fapes-01", campo: "restricao_ies_sugerida", valor: "pendente_conflito", documento_id: "fapes01-anexo4", pagina: 3,
        trecho_origem: "Anexo IV, Cl. Quarta, XVII: pública ou privada sem fins lucrativos. Item 6.4 do edital: IES pública ou privada." }),
    ],
  },
  {
    ...base, id: "ex-capes-11", titulo: "Programa de Desenvolvimento da Pós-Graduação em Áreas Estratégicas", numero: "11", ano: 2026,
    fonte: { slug: "capes", nome: "CAPES", esfera: "nacional", uf: null }, situacao: "aberto", status_curadoria: "publicado",
    abrangencia: "nacional", restricao_ies: "exclui_privadas_com_fins_lucrativos", url_oficial: "https://exemplo.invalid/capes-11-2026",
    requisitos_ies: "ICT pública ou entidade privada sem fins lucrativos.",
    resumo_tldr: "Apoio a projetos de pós-graduação em áreas estratégicas, executados por ICT pública ou sem fins lucrativos.",
    objetivo: "Fortalecer programas de pós-graduação em áreas consideradas estratégicas.", areas: ["Pós-graduação"],
    valor_total_reais: null, valor_tipo: "nao_informado", valor_confirmado_em: null,
    documentos: [doc("capes11-edital", "edital", "Edital CAPES 11/2026"), doc("capes11-ret1", "retificacao", "Retificação nº 1", 1)],
    rodadas: [rodada({ id: "capes11-r1", edital_id: "ex-capes-11", ordem: 1, abertura: "2026-11-01T12:00:00Z", prazo_fim: "2027-01-30T02:59:00Z", data_oficial: "2027-01-29", prazo_estado: "desconhecido" })],
    elegibilidade: [
      eleg({ id: "capes11-g1", edital_id: "ex-capes-11", tipo_participante: "ict", papel: "executora", natureza: "publica", estado: "permitido", forma: "direta",
        evidencias: [ev("capes11-e1", "capes11-g1", "capes11-edital", "3.1", "2", "A instituição executora deverá ser ICT pública ou entidade privada sem fins lucrativos.")] }),
      eleg({ id: "capes11-g2", edital_id: "ex-capes-11", tipo_participante: "ict", papel: "executora", natureza: "privada_sem_fins_lucrativos", estado: "permitido", forma: "direta",
        evidencias: [ev("capes11-e2", "capes11-g2", "capes11-edital", "3.1", "2", "A instituição executora deverá ser ICT pública ou entidade privada sem fins lucrativos.")] }),
      // v2.2: não existe linha "ICT privada com fins lucrativos". A restrição a instituições com fins lucrativos é das IES.
      eleg({ id: "capes11-g4", edital_id: "ex-capes-11", tipo_participante: "ies", papel: "executora", natureza: "publica", estado: "permitido", forma: "direta",
        evidencias: [ev("capes11-e4", "capes11-g4", "capes11-edital", "3.2", "2", CAPES_TRECHO)] }),
      eleg({ id: "capes11-g5", edital_id: "ex-capes-11", tipo_participante: "ies", papel: "executora", natureza: "privada_sem_fins_lucrativos", estado: "permitido", forma: "direta",
        evidencias: [ev("capes11-e5", "capes11-g5", "capes11-edital", "3.2", "2", CAPES_TRECHO)] }),
      eleg({ id: "capes11-g6", edital_id: "ex-capes-11", tipo_participante: "ies", papel: "executora", natureza: "privada_com_fins_lucrativos", estado: "proibido", forma: "proibida",
        evidencias: [ev("capes11-e6", "capes11-g6", "capes11-edital", "3.2", "2", CAPES_TRECHO)] }),
    ],
    propostas: [
      proposta({ id: "capes11-p1", edital_id: "ex-capes-11", campo: "hora_limite_sugerida", valor: "23h59", documento_id: "capes11-ret1", pagina: 1,
        trecho_origem: "Retificação nº 1, item 2: as propostas serão recebidas até as 23h59 (horário de Brasília) da data limite." }),
    ],
  },
  {
    ...base, id: "ex-confap-116", titulo: "Water4All: chamada transnacional conjunta", numero: "116", ano: 2026,
    fonte: { slug: "confap", nome: "CONFAP", esfera: "nacional", uf: null }, situacao: "aberto", status_curadoria: "publicado",
    abrangencia: "internacional", restricao_ies: "nao_informado", url_oficial: "https://exemplo.invalid/confap-116",
    resumo_tldr: "Projetos em consórcio internacional sobre segurança hídrica.", areas: ["Recursos hídricos"],
    valor_total_reais: null, valor_tipo: "por_agencia", valor_confirmado_em: null,
    documentos: [doc("confap116-call", "edital", "Call text Water4All")],
    rodadas: [
      rodada({ id: "confap116-r1", edital_id: "ex-confap-116", ordem: 1, abertura: "2026-09-10T12:00:00Z", prazo_fim: "2026-11-10T13:00:00Z", data_oficial: "2026-11-10", hora_declarada: "15h", fuso_original: "CEST", prazo_estado: "conflito_de_fuso",
        observacao: "A fonte declara CEST, mas em 10/11/2026 a Europa já está em CET: uma hora de incerteza." }),
      rodada({ id: "confap116-r2", edital_id: "ex-confap-116", ordem: 2, abertura: "2027-01-15T12:00:00Z", prazo_fim: "2027-04-06T13:00:00Z", data_oficial: "2027-04-06", hora_declarada: "15h", fuso_original: "CEST", prazo_estado: "confirmado" }),
    ],
    // Nomenclatura estrangeira ("entities"): a ICT fica como proposta de natureza não definida, com o trecho original, para revisão humana.
    elegibilidade: (["ies", "ict", "empresa"] as const).map(tipo => eleg({ id: `confap116-${tipo}`, edital_id: "ex-confap-116", tipo_participante: tipo, papel: "executora", natureza: tipo === "empresa" ? "privada_com_fins_lucrativos" : "nao_informado", estado: "condicionado", forma: "condicionada",
      condicao: "Consórcio com ao menos 3 parceiros financiados de 3 países, sendo 2 entidades independentes de Estados-Membros da UE.", territorio: "BR",
      evidencias: [ev(`confap116-e-${tipo}`, `confap116-${tipo}`, "confap116-call", "4.2", "9", "Consortia must include at least three funded partners from three different countries, including two independent entities from EU Member States.")] }, tipo !== "ict")),
  },
  {
    ...base, id: "ex-cnpq-40", titulo: "Chamada de apoio a projetos de inovação", numero: "40", ano: 2026,
    fonte: { slug: "cnpq", nome: "CNPq", esfera: "nacional", uf: null }, situacao: "aberto", status_curadoria: "publicado",
    abrangencia: "nacional", restricao_ies: "sem_restricao", url_oficial: "https://exemplo.invalid/cnpq-40-2026",
    resumo_tldr: "Apoio a projetos de inovação executados por empresas, ICT e organizações sem fins lucrativos.", areas: ["Inovação"],
    valor_total_reais: 20000000, valor_tipo: "estimado", valor_confirmado_em: null,
    documentos: [doc("cnpq40-chamada", "edital", "Chamada CNPq 40/2026")],
    rodadas: [rodada({ id: "cnpq40-r1", edital_id: "ex-cnpq-40", ordem: 1, abertura: "2026-12-01T12:00:00Z", prazo_fim: "2027-02-16T02:59:00Z", data_oficial: "2027-02-15", hora_declarada: "23h59", fuso_original: "horário de Brasília", prazo_estado: "confirmado" })],
    elegibilidade: ([["empresa", "privada_com_fins_lucrativos"], ["ict", "publica"], ["ict", "privada_sem_fins_lucrativos"], ["organizacao_social", "privada_sem_fins_lucrativos"]] as const).map(([tipo, natureza]) => eleg({
      id: `cnpq40-${tipo}-${natureza}`, edital_id: "ex-cnpq-40", tipo_participante: tipo, papel: "executora", natureza, estado: "permitido", forma: "direta", territorio: "sem_exigencia",
      evidencias: [ev(`cnpq40-e-${tipo}-${natureza}`, `cnpq40-${tipo}-${natureza}`, "cnpq40-chamada", "3.2", "3", "Poderão ser executoras empresas privadas, ICT e organizações sem fins lucrativos.")] })),
  },
  {
    // Incompatibilidade JURÍDICA (contrato 3.1.2): a chamada admite ICT e não veda nominalmente a IES com fins lucrativos.
    ...base, id: "ex-cnpq-27", titulo: "Chamada de apoio a projetos executados por ICT", numero: "27", ano: 2026,
    fonte: { slug: "cnpq", nome: "CNPq", esfera: "nacional", uf: null }, situacao: "aberto", status_curadoria: "publicado",
    abrangencia: "nacional", restricao_ies: "outra", url_oficial: "https://exemplo.invalid/cnpq-27-2026",
    requisitos_ies: "A executora deve ser ICT. IES privada com fins lucrativos não é ICT por lei; o edital não a veda expressamente.",
    resumo_tldr: "Apoio a projetos de pesquisa executados por ICT pública ou privada sem fins lucrativos.", areas: ["Pesquisa aplicada"],
    valor_total_reais: null, valor_tipo: "nao_informado", valor_confirmado_em: null,
    documentos: [doc("cnpq27-chamada", "edital", "Chamada CNPq 27/2026")],
    rodadas: [rodada({ id: "cnpq27-r1", edital_id: "ex-cnpq-27", ordem: 1, abertura: "2026-12-01T12:00:00Z", prazo_fim: "2027-03-02T02:59:00Z", data_oficial: "2027-03-01", prazo_estado: "desconhecido" })],
    elegibilidade: ([["ict", "publica", "permitido"], ["ict", "privada_sem_fins_lucrativos", "permitido"], ["ies", "privada_com_fins_lucrativos", "incompativel_juridicamente"]] as const).map(([tipo, natureza, estado]) => eleg({
      id: `cnpq27-${tipo}-${natureza}`, edital_id: "ex-cnpq-27", tipo_participante: tipo, papel: "executora", natureza, estado, forma: estado === "permitido" ? "direta" : null,
      evidencias: [ev(`cnpq27-e-${tipo}-${natureza}`, `cnpq27-${tipo}-${natureza}`, "cnpq27-chamada", "3.1", "2", "A instituição executora deverá ser Instituição Científica, Tecnológica e de Inovação (ICT).")] })),
    propostas: [
      proposta({ id: "cnpq27-p1", edital_id: "ex-cnpq-27", campo: "restricao_ies_sugerida", valor: "incompativel_juridicamente", documento_id: "cnpq27-chamada", pagina: 2,
        trecho_origem: "Item 3.1: a instituição executora deverá ser ICT. Não há vedação nominal a instituições com fins lucrativos." }),
    ],
  },
  {
    ...base, id: "ex-finep-755", titulo: "Subvenção econômica para inovação em empresas", numero: "FINEP-755727", ano: 2026,
    fonte: { slug: "finep", nome: "Finep", esfera: "nacional", uf: null }, situacao: "aberto", status_curadoria: "publicado",
    abrangencia: "nacional", restricao_ies: "nao_informado", url_oficial: "https://exemplo.invalid/finep-755727",
    resumo_tldr: "Subvenção para projetos de inovação conduzidos por empresas brasileiras.", areas: ["Inovação", "Indústria"],
    valor_total_reais: null, valor_tipo: "nao_informado", valor_confirmado_em: null,
    documentos: [doc("finep755-edital", "edital", "Edital FINEP-755727")],
    rodadas: [rodada({ id: "finep755-r1", edital_id: "ex-finep-755", ordem: 1, abertura: "2027-03-01T12:00:00Z", prazo_fim: "2027-05-01T02:59:00Z", data_oficial: "2027-04-30", prazo_estado: "desconhecido" })],
    elegibilidade: [eleg({ id: "finep755-g1", edital_id: "ex-finep-755", tipo_participante: "empresa", papel: "executora", natureza: "privada_com_fins_lucrativos", estado: "permitido", forma: "direta", territorio: "BR",
      evidencias: [ev("finep755-e1", "finep755-g1", "finep755-edital", "2.1", "2", "São elegíveis empresas brasileiras de qualquer porte.")] })],
  },
  {
    ...base, id: "ex-outra-uf", titulo: "Apoio a grupos emergentes de pesquisa (restrito a outra UF)", numero: "07", ano: 2026,
    fonte: { slug: "fundacao-rj", nome: "Fundação estadual (RJ)", esfera: "estadual", uf: "RJ" }, situacao: "aberto", status_curadoria: "publicado",
    abrangencia: "estadual", restricao_ies: "sem_restricao", url_oficial: "https://exemplo.invalid/rj-07-2026",
    resumo_tldr: "Chamada regional: só para pesquisadores vinculados a instituições sediadas no Rio de Janeiro.", areas: ["Pesquisa básica"],
    valor_total_reais: 5000000, valor_tipo: "total", valor_confirmado_em: "2026-12-01T12:00:00Z",
    documentos: [doc("rj07-edital", "edital", "Edital 07/2026")],
    rodadas: [rodada({ id: "rj07-r1", edital_id: "ex-outra-uf", ordem: 1, abertura: "2026-12-05T12:00:00Z", prazo_fim: "2027-02-01T02:59:00Z", data_oficial: "2027-01-31", prazo_estado: "desconhecido" })],
    elegibilidade: [eleg({ id: "rj07-g1", edital_id: "ex-outra-uf", tipo_participante: "ies", papel: "proponente", natureza: "nao_informado", estado: "permitido", forma: "direta", territorio: "RJ",
      evidencias: [ev("rj07-e1", "rj07-g1", "rj07-edital", "2.3", "2", "O proponente deve ter vínculo com instituição sediada no Estado do Rio de Janeiro.")] })],
  },
  {
    ...base, id: "ex-antiga", titulo: "Ficha antiga, anterior ao contrato v2.2", numero: "18", ano: 2025,
    fonte: { slug: "cnpq", nome: "CNPq", esfera: "nacional", uf: null }, situacao: "em_julgamento", status_curadoria: "publicado",
    abrangencia: "nacional", restricao_ies: null, url_oficial: "https://exemplo.invalid/cnpq-18-2025",
    resumo_tldr: "Ficha publicada antes da v2.2: sem classificações de elegibilidade e com rodada no formato antigo.", areas: ["Ciências da vida"],
    valor_total_reais: null, valor_tipo: null, valor_confirmado_em: null,
    documentos: [doc("cnpq18-chamada", "edital", "Chamada CNPq 18/2025")],
    rodadas: [rodada({ id: "cnpq18-r1", edital_id: "ex-antiga", ordem: 1, abertura: "2026-06-01T12:00:00Z", prazo_fim: "2026-09-01T02:59:00Z" })],
  },
  {
    ...base, id: "ex-cnpq-36", titulo: "Chamada com extração ainda não concluída", numero: "36", ano: 2026,
    fonte: { slug: "cnpq", nome: "CNPq", esfera: "nacional", uf: null }, situacao: "aberto", status_curadoria: "rascunho",
    abrangencia: null, restricao_ies: null, url_oficial: "https://exemplo.invalid/cnpq-36-2026",
    valor_total_reais: null, valor_tipo: null, valor_confirmado_em: null,
    documentos: [doc("cnpq36-chamada", "edital", "Chamada CNPq 36/2026")],
    rodadas: [rodada({ id: "cnpq36-r1", edital_id: "ex-cnpq-36", ordem: 1 })],
    elegibilidade: [eleg({ id: "cnpq36-g1", edital_id: "ex-cnpq-36", tipo_participante: "ies", papel: "proponente", natureza: "nao_informado", estado: "pendente_analise" }, false)],
  },
];

export const CURADORA_EXEMPLO = CURADORA;
/** Momento fixo da prévia, para que os estados das rodadas não mudem conforme o dia em que se abre a tela. */
export const AGORA_EXEMPLO = new Date("2026-12-24T15:00:00Z").getTime();
