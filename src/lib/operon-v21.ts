// Contrato de Dados v2.2 do Operon (substitui a v2.1): regras puras, sem acesso ao banco.
// Os nomes dos campos são os do contrato e de docs/operon-v2.2/migracao_v2_2_fase_a.sql; não renomear.

export type TipoParticipante = "ies" | "ict" | "empresa" | "pesquisador" | "organizacao_social" | "orgao_publico" | "outra";
export type Papel = "proponente" | "executora" | "coexecutora" | "parceira" | "beneficiaria";
export type Natureza = "publica" | "privada_sem_fins_lucrativos" | "privada_com_fins_lucrativos" | "nao_aplicavel" | "nao_informado";
export type Forma = "direta" | "condicionada" | "proibida";
export type EstadoElegibilidade = "permitido" | "proibido" | "condicionado" | "nao_informado" | "pendente_analise" | "conflito_documental" | "incompativel_juridicamente";
export type PrazoEstado = "confirmado" | "desconhecido" | "conflito_de_fuso";
export type Etapa = "submissao" | "julgamento" | "recurso" | "resultado_preliminar" | "resultado_final" | "contratacao";

export interface DocumentoOficial { id: string; tipo: string; rotulo: string; url: string; versao: number; substituido: boolean; publicado_em?: string | null }
export interface Evidencia {
  id: string; elegibilidade_id: string; documento_id: string | null; versao: string | null; item: string | null;
  pagina: string | null; url: string | null; trecho: string; divergente: boolean;
}
export interface Elegibilidade {
  id: string; edital_id: string; tipo_participante: TipoParticipante; papel: Papel; natureza: Natureza;
  forma: Forma | null; estado: EstadoElegibilidade; condicao: string | null; territorio: string | null;
  status: "proposto" | "confirmado"; confirmado_por: string | null; confirmado_em: string | null;
  evidencias: Evidencia[];
}
export interface LinhaRodada {
  id: string; edital_id: string; ordem: number; abertura: string | null; prazo_fim: string | null;
  observacao?: string | null; resultado_em?: string | null;
  // colunas novas da v2.1: todas nulas nas rodadas antigas
  etapa?: Etapa | null; data_oficial?: string | null; hora_declarada?: string | null; fuso_original?: string | null;
  prazo_estado?: PrazoEstado | null; rodada_id?: string | null; valor_reais?: number | null;
}
export interface PropostaExtracao {
  id: string; edital_id: string; campo: string; valor: string | null; trecho_origem: string | null;
  documento_id: string | null; url_origem: string | null; pagina: number | null;
  confianca: "alta" | "media" | "baixa"; status: "pendente" | "aprovado" | "editado" | "descartado";
  revisado_por?: string | null; revisado_em?: string | null;
}
export interface RegistroHistorico {
  quando: string; campo: string; acao: "aceitar" | "editar" | "rejeitar" | "confirmar";
  anterior: string | null; novo: string | null;
  aprovado_por: string;   // curador humano que decidiu
  executado_por: string;  // quem gravou (pessoa no portal ou agente sob ordem)
}
export interface FichaV21 {
  id: string; titulo: string; numero: string; ano: number;
  fonte: { slug: string; nome: string; esfera: "estadual" | "nacional" | null; uf: string | null };
  situacao: "aberto" | "em_julgamento" | "encerrado" | "resultado" | "revogado";
  status_curadoria: "rascunho" | "em_revisao" | "publicado" | "descartado";
  abrangencia: "estadual" | "nacional" | "internacional" | null;
  restricao_ies: string | null; requisitos_ies: string | null;
  resumo_tldr: string | null; objetivo: string | null; quem_pode: string | null; recursos: string | null;
  areas: string[]; url_oficial: string;
  valor_total_reais: number | null; valor_tipo: "total" | "estimado" | "por_agencia" | "nao_informado" | null; valor_confirmado_em: string | null;
  documentos: DocumentoOficial[]; rodadas: LinhaRodada[]; elegibilidade: Elegibilidade[];
  propostas: PropostaExtracao[]; historico: RegistroHistorico[];
}

export const ROTULO_TIPO: Record<TipoParticipante, string> = {
  ies: "IES", ict: "ICT", empresa: "Empresa", pesquisador: "Pesquisador",
  organizacao_social: "Organização social", orgao_publico: "Órgão público", outra: "Outra",
};
export const ROTULO_PAPEL: Record<Papel, string> = {
  proponente: "Proponente", executora: "Executora", coexecutora: "Coexecutora", parceira: "Parceira", beneficiaria: "Beneficiária",
};
export const ROTULO_NATUREZA: Record<Natureza, string> = {
  publica: "Pública", privada_sem_fins_lucrativos: "Privada sem fins lucrativos",
  privada_com_fins_lucrativos: "Privada com fins lucrativos", nao_aplicavel: "Pessoa física", nao_informado: "Natureza não especificada",
};
export const ROTULO_ESTADO: Record<EstadoElegibilidade, string> = {
  permitido: "Permitido", proibido: "Proibido", condicionado: "Condicionado",
  nao_informado: "Edital não informa", pendente_analise: "Análise pendente", conflito_documental: "Conflito entre documentos",
  incompativel_juridicamente: "Incompatível por lei",
};
export const ROTULO_ETAPA: Record<Etapa, string> = {
  submissao: "Submissão", julgamento: "Julgamento", recurso: "Recurso",
  resultado_preliminar: "Resultado preliminar", resultado_final: "Resultado final", contratacao: "Contratação",
};
export const ROTULO_RESTRICAO: Record<string, string> = {
  sem_restricao: "Sem restrição para IES", exclui_privadas_com_fins_lucrativos: "Exclui privadas com fins lucrativos",
  somente_publicas: "Somente IES públicas", outra: "Outra restrição", nao_informado: "Edital não informa",
  pendente_conflito: "Em esclarecimento: documentos oficiais divergem",
};
/** Valor que o coletor propõe mas que não existe no campo publicado (contrato 3.5): vai para a matriz, não para o resumo. */
export const ROTULO_PROPOSTA_RESTRICAO: Record<string, string> = {
  ...ROTULO_RESTRICAO, incompativel_juridicamente: "Incompatível por lei, sem vedação expressa no edital",
};
export const propostaSemEquivalentePublicado = (p: Pick<PropostaExtracao, "campo" | "valor">) =>
  p.campo === "restricao_ies_sugerida" && !!p.valor && !(p.valor in ROTULO_RESTRICAO);
export const CAMPO_PUBLICADO: Record<string, string> = { restricao_ies_sugerida: "restricao_ies", hora_limite_sugerida: "hora_declarada" };

// ---------------------------------------------------------------- tipo × natureza (v2.2)

export const BASE_LEGAL_ICT = "Lei nº 10.973/2004, art. 2º, V, e Decreto nº 9.283/2018, art. 2º, IV e V";
/** Proibido é vedação declarada no edital. Incompatível é ausência da categoria exigida, por definição legal. Nunca se mostram iguais. */
export const EXPLICACAO_ESTADO: Partial<Record<EstadoElegibilidade, string>> = {
  proibido: "Vedação declarada: o edital exclui expressamente este participante.",
  incompativel_juridicamente: `O edital não veda este participante expressamente. Ele exige uma categoria da qual este participante não faz parte por definição legal (${BASE_LEGAL_ICT}). Confira se a chamada admite outra forma de participação.`,
};
/** Naturezas que cada tipo admite. Tipo, natureza e papel são dimensões independentes. */
export const NATUREZAS_POR_TIPO: Partial<Record<TipoParticipante, Natureza[]>> = {
  ies: ["publica", "privada_sem_fins_lucrativos", "privada_com_fins_lucrativos"],
  ict: ["publica", "privada_sem_fins_lucrativos"],
  empresa: ["privada_com_fins_lucrativos"],
};
const NATUREZAS_INSTITUCIONAIS: Natureza[] = ["publica", "privada_sem_fins_lucrativos", "privada_com_fins_lucrativos"];
/** Opções de natureza que o filtro público oferece para o tipo escolhido. */
export const naturezasDoFiltro = (tipo: TipoParticipante | "todos"): Natureza[] =>
  tipo === "pesquisador" ? [] : tipo === "todos" ? NATUREZAS_INSTITUCIONAIS : NATUREZAS_POR_TIPO[tipo] ?? NATUREZAS_INSTITUCIONAIS;

export type ProblemaCombinacao = { codigo: "combinacao_invalida" | "natureza_desconhecida" | "natureza_fora_do_padrao"; texto: string };
/**
 * ICT privada com fins lucrativos não existe na lei: não é categoria válida nem vedação do edital.
 * ICT de natureza desconhecida é pendência. Empresa é privada com fins lucrativos salvo definição expressa.
 */
export function problemaCombinacao(tipo: TipoParticipante, natureza: Natureza): ProblemaCombinacao | null {
  if (tipo === "ict" && natureza === "privada_com_fins_lucrativos")
    return { codigo: "combinacao_invalida", texto: `ICT não pode ser privada com fins lucrativos (${BASE_LEGAL_ICT}): ICT é entidade pública ou privada sem fins lucrativos. Se o documento trata de empresa, classifique como Empresa.` };
  if (tipo === "ict" && !NATUREZAS_POR_TIPO.ict!.includes(natureza))
    return { codigo: "natureza_desconhecida", texto: "Natureza da ICT não definida: pendência de revisão. Classifique como pública ou privada sem fins lucrativos, conforme o documento, antes de confirmar." };
  if (tipo === "empresa" && natureza !== "privada_com_fins_lucrativos")
    return { codigo: "natureza_fora_do_padrao", texto: "Empresa é privada com fins lucrativos por padrão. Outra natureza exige definição expressa no documento e revisão humana." };
  return null;
}
/** Linha que não pode sustentar nenhuma resposta ao público. */
export const semValor = (l: Pick<Elegibilidade, "tipo_participante" | "natureza">) => {
  const p = problemaCombinacao(l.tipo_participante, l.natureza);
  return p?.codigo === "combinacao_invalida" || p?.codigo === "natureza_desconhecida";
};

const FUSO_BR = "America/Sao_Paulo";
const instante = (v: string | null | undefined) => { const t = v ? new Date(v).getTime() : NaN; return Number.isNaN(t) ? null : t; };
const dataBr = (ms: number) => new Date(ms).toLocaleDateString("pt-BR", { timeZone: FUSO_BR, day: "2-digit", month: "2-digit", year: "numeric" });
const diaBr = (ms: number) => new Intl.DateTimeFormat("en-CA", { timeZone: FUSO_BR }).format(new Date(ms));
/** Data civil AAAA-MM-DD exibida como DD/MM/AAAA, sem passar por fuso. */
export const dataCivil = (iso: string) => iso.slice(0, 10).split("-").reverse().join("/");

// ---------------------------------------------------------------- elegibilidade

export interface CelulaMatriz { tipo: TipoParticipante; papel: Papel; linhas: Elegibilidade[] }
const ORDEM_NATUREZA: Natureza[] = ["publica", "privada_sem_fins_lucrativos", "privada_com_fins_lucrativos", "nao_aplicavel", "nao_informado"];

/** Agrupa por tipo e papel; as naturezas ficam lado a lado dentro do mesmo grupo. */
export function matrizElegibilidade(linhas: Elegibilidade[]): CelulaMatriz[] {
  const grupos = new Map<string, CelulaMatriz>();
  for (const l of linhas) {
    const chave = `${l.tipo_participante}|${l.papel}`;
    if (!grupos.has(chave)) grupos.set(chave, { tipo: l.tipo_participante, papel: l.papel, linhas: [] });
    grupos.get(chave)!.linhas.push(l);
  }
  const tipos = Object.keys(ROTULO_TIPO); const papeis = Object.keys(ROTULO_PAPEL);
  return [...grupos.values()]
    .map(g => ({ ...g, linhas: [...g.linhas].sort((a, b) => ORDEM_NATUREZA.indexOf(a.natureza) - ORDEM_NATUREZA.indexOf(b.natureza)) }))
    .sort((a, b) => tipos.indexOf(a.tipo) - tipos.indexOf(b.tipo) || papeis.indexOf(a.papel) - papeis.indexOf(b.papel));
}

export const evidenciasDivergentes = (l: Elegibilidade) => l.evidencias.filter(e => e.divergente);

/** Endereço para abrir o documento oficial na página indicada; o trecho é só o ponteiro. */
export function linkEvidencia(e: Pick<Evidencia, "documento_id" | "url" | "pagina">, documentos: DocumentoOficial[]): string | null {
  const base = e.url || documentos.find(d => d.id === e.documento_id)?.url || null;
  if (!base) return null;
  const pagina = e.pagina?.match(/\d+/)?.[0];
  return pagina && !base.includes("#") ? `${base}#page=${pagina}` : base;
}

export type RespostaPerfil = "permitido" | "condicionado" | "proibido" | "incompativel" | "em_esclarecimento" | "sem_informacao" | "combinacao_invalida";
export interface PerfilParticipante { tipo: TipoParticipante; natureza?: Natureza | null; papel?: Papel | null }
const GENERICA: Natureza[] = ["nao_informado", "nao_aplicavel"];

/**
 * O que a curadoria CONFIRMOU para um perfil. Propostas não contam.
 * "Edital não informa" e "análise pendente" nunca viram permissão.
 * Só contam linhas do MESMO tipo: empresa aceita não autoriza IES, e vice-versa.
 */
export function respostaParaPerfil(ficha: Pick<FichaV21, "elegibilidade">, perfil: PerfilParticipante): RespostaPerfil {
  if (perfil.natureza && problemaCombinacao(perfil.tipo, perfil.natureza)?.codigo === "combinacao_invalida") return "combinacao_invalida";
  const base = ficha.elegibilidade.filter(l => l.status === "confirmado" && !semValor(l) && l.tipo_participante === perfil.tipo
    && (!perfil.papel || l.papel === perfil.papel));
  const porPapel = new Map<Papel, Elegibilidade[]>();
  base.forEach(l => porPapel.set(l.papel, [...(porPapel.get(l.papel) ?? []), l]));
  const respostas: RespostaPerfil[] = [];
  for (const linhas of porPapel.values()) {
    // a linha da natureza exata prevalece sobre a linha genérica
    const exatas = perfil.natureza ? linhas.filter(l => l.natureza === perfil.natureza) : [];
    const alvo = perfil.natureza ? (exatas.length ? exatas : linhas.filter(l => GENERICA.includes(l.natureza))) : linhas;
    const estados = alvo.map(l => l.estado);
    if (!estados.length) continue;
    if (estados.includes("permitido")) respostas.push("permitido");
    else if (estados.includes("condicionado")) respostas.push("condicionado");
    else if (estados.includes("conflito_documental")) respostas.push("em_esclarecimento");
    else if (estados.every(e => e === "proibido")) respostas.push("proibido");
    // incompatibilidade jurídica nunca é respondida como "proibido": o edital não vedou
    else if (estados.every(e => e === "proibido" || e === "incompativel_juridicamente")) respostas.push("incompativel");
    else respostas.push("sem_informacao");
  }
  const ordem: RespostaPerfil[] = ["permitido", "condicionado", "em_esclarecimento", "incompativel", "proibido", "sem_informacao"];
  return ordem.find(r => respostas.includes(r)) ?? "sem_informacao";
}

/** Destaque público de restrição a IES com fins lucrativos, sem tratar lacuna como autorização. Regras para empresas não contam aqui. */
export function avisoFinsLucrativos(ficha: Pick<FichaV21, "elegibilidade" | "restricao_ies">): { tom: "restricao" | "esclarecimento" | "incompatibilidade"; texto: string } | null {
  const linhas = ficha.elegibilidade.filter(l => l.status === "confirmado" && l.tipo_participante === "ies" && l.natureza === "privada_com_fins_lucrativos");
  if (ficha.restricao_ies === "pendente_conflito" || linhas.some(l => l.estado === "conflito_documental"))
    return { tom: "esclarecimento", texto: "Participação de instituições com fins lucrativos em esclarecimento: os documentos oficiais divergem." };
  // a matriz confirmada prevalece sobre o resumo: sem vedação declarada, não se anuncia "exclui"
  if (linhas.some(l => l.estado === "incompativel_juridicamente") && !linhas.some(l => l.estado === "proibido"))
    return { tom: "incompatibilidade", texto: "O edital exige uma categoria, como ICT, que por lei não inclui instituições privadas com fins lucrativos. Não há vedação expressa no edital." };
  if (ficha.restricao_ies === "exclui_privadas_com_fins_lucrativos" || ficha.restricao_ies === "somente_publicas" || linhas.some(l => l.estado === "proibido"))
    return { tom: "restricao", texto: ficha.restricao_ies === "somente_publicas" ? "Restrito a instituições públicas." : "Exclui instituições privadas com fins lucrativos." };
  return null;
}

// ---------------------------------------------------------------- território

/** UFs exigidas do proponente. null = qualquer UF. Lê a convenção proposta para oe_elegibilidade.territorio. */
export function ufsExigidas(ficha: Pick<FichaV21, "elegibilidade" | "abrangencia" | "fonte">): string[] | null {
  const territorios = ficha.elegibilidade
    .filter(l => l.status === "confirmado" && l.papel === "proponente" && l.territorio?.trim())
    .map(l => l.territorio!.trim());
  if (territorios.length) {
    const ufs = new Set<string>();
    for (const t of territorios) {
      if (/^(sem_exigencia|BR)$/i.test(t)) return null;
      (t.match(/\b[A-Z]{2}\b/g) ?? []).filter(s => s !== "BR").forEach(s => ufs.add(s));
    }
    return ufs.size ? [...ufs].sort() : null;
  }
  // ficha antiga, sem classificação: chamada estadual vale para a UF da fonte
  return ficha.abrangencia === "estadual" && ficha.fonte.uf ? [ficha.fonte.uf] : null;
}
export const aceitaUf = (ficha: Parameters<typeof ufsExigidas>[0], uf: string) => { const ufs = ufsExigidas(ficha); return ufs == null || ufs.includes(uf); };

// ---------------------------------------------------------------- cronograma

export interface RodadaComEtapas { rodada: LinhaRodada; etapas: LinhaRodada[] }
/** Linhas que as telas antigas devem continuar tratando como rodada de inscrição. */
export const rodadasDeInscricao = (linhas: LinhaRodada[]) =>
  linhas.filter(l => !l.rodada_id && (!l.etapa || l.etapa === "submissao")).sort((a, b) => a.ordem - b.ordem);

/** Cada etapa fica presa à sua rodada; etapas sem rodada válida voltam em "orfas", nunca misturadas. */
export function montarCronograma(linhas: LinhaRodada[]): { rodadas: RodadaComEtapas[]; orfas: LinhaRodada[] } {
  const raizes = linhas.filter(l => !l.rodada_id).sort((a, b) => a.ordem - b.ordem);
  const ids = new Set(raizes.map(r => r.id));
  const etapas = linhas.filter(l => l.rodada_id);
  const ordemEtapa = Object.keys(ROTULO_ETAPA);
  return {
    rodadas: raizes.map(rodada => ({
      rodada,
      etapas: etapas.filter(e => e.rodada_id === rodada.id && e.edital_id === rodada.edital_id)
        .sort((a, b) => ordemEtapa.indexOf(a.etapa ?? "") - ordemEtapa.indexOf(b.etapa ?? "") || a.ordem - b.ordem),
    })),
    orfas: etapas.filter(e => !ids.has(e.rodada_id!)),
  };
}

export interface PrazoApresentado {
  data: string | null;
  /** Só existe quando a hora foi declarada na fonte e confirmada. */
  horario: { declarado: string; convertido: string | null } | null;
  aviso: string | null;
}
const ehBrasilia = (fuso: string | null | undefined) => !fuso || /bras[ií]lia|\bBRT\b|america\/sao_paulo/i.test(fuso);

/** Sem hora comprovada, ou com conflito de fuso, só a data. Nunca um horário presumido. */
export function apresentarPrazo(l: Pick<LinhaRodada, "prazo_fim" | "data_oficial" | "hora_declarada" | "fuso_original" | "prazo_estado">): PrazoApresentado {
  const ms = instante(l.prazo_fim);
  const data = l.data_oficial ? dataCivil(l.data_oficial) : ms != null ? dataBr(ms) : null;
  if (!data) return { data: null, horario: null, aviso: "Prazo ainda não divulgado." };
  if (l.prazo_estado === "conflito_de_fuso")
    return { data, horario: null, aviso: "Horário em conferência na fonte oficial. Confirme no edital." };
  if (l.prazo_estado !== "confirmado" || !l.hora_declarada?.trim())
    return { data, horario: null, aviso: "Horário não declarado no edital. Confira a fonte oficial." };
  const brasilia = ehBrasilia(l.fuso_original);
  const declarado = `${l.hora_declarada.trim()} (${brasilia ? "horário de Brasília" : l.fuso_original})`;
  const convertido = !brasilia && ms != null
    ? `${new Date(ms).toLocaleTimeString("pt-BR", { timeZone: FUSO_BR, hour: "2-digit", minute: "2-digit" })} (horário de Brasília)` : null;
  return { data, horario: { declarado, convertido }, aviso: null };
}

export type EstadoRodada = "encerrada" | "futura" | "aberta" | "indefinida";
export interface SituacaoRodada { estado: EstadoRodada; texto: string }

/** Rodada futura nunca aparece como aberta. No dia do encerramento sem hora confirmada, manda conferir a fonte. */
export function estadoDaRodada(l: LinhaRodada, agora = Date.now()): SituacaoRodada {
  const abre = instante(l.abertura);
  const fim = instante(l.prazo_fim);
  const diaFim = l.data_oficial?.slice(0, 10) ?? (fim != null ? diaBr(fim) : null);
  if (abre != null && abre > agora) return { estado: "futura", texto: `Abre em ${dataBr(abre)}` };
  if (!diaFim) return abre != null ? { estado: "aberta", texto: "Aberta, prazo final não divulgado" } : { estado: "indefinida", texto: "Datas não divulgadas" };
  const hoje = diaBr(agora);
  const horaConfirmada = l.prazo_estado === "confirmado" && !!l.hora_declarada?.trim() && fim != null;
  if (horaConfirmada ? fim! < agora : diaFim < hoje) return { estado: "encerrada", texto: `Encerrada em ${dataCivil(diaFim)}` };
  if (diaFim === hoje && !horaConfirmada) return { estado: "aberta", texto: "Encerra hoje. Horário não confirmado: confira a fonte" };
  return { estado: "aberta", texto: `Aberta até ${dataCivil(diaFim)}` };
}

export type SituacaoChamada = "aberta" | "futura" | "em_julgamento" | "encerrada" | "indefinida";
export const ROTULO_SITUACAO_CHAMADA: Record<SituacaoChamada, string> = {
  aberta: "Aberta", futura: "Abre em breve", em_julgamento: "Em julgamento", encerrada: "Encerrada", indefinida: "Situação a confirmar",
};
export function situacaoDaChamada(ficha: Pick<FichaV21, "situacao" | "rodadas">, agora = Date.now()): { situacao: SituacaoChamada; rodada: LinhaRodada | null; texto: string } {
  const estados = rodadasDeInscricao(ficha.rodadas).map(r => ({ r, s: estadoDaRodada(r, agora) }));
  const aberta = estados.find(e => e.s.estado === "aberta");
  if (aberta) return { situacao: "aberta", rodada: aberta.r, texto: aberta.s.texto };
  const futura = estados.find(e => e.s.estado === "futura");
  if (futura) return { situacao: "futura", rodada: futura.r, texto: futura.s.texto };
  if (ficha.situacao === "em_julgamento") return { situacao: "em_julgamento", rodada: null, texto: "Inscrições encerradas, acompanhe o resultado" };
  if (["encerrado", "resultado", "revogado"].includes(ficha.situacao) || (estados.length && estados.every(e => e.s.estado === "encerrada")))
    return { situacao: "encerrada", rodada: null, texto: "Inscrições encerradas" };
  return { situacao: "indefinida", rodada: null, texto: "Prazo ainda não divulgado" };
}

// ---------------------------------------------------------------- publicação

export interface Pendencia { codigo: string; texto: string }
const TIPOS_RETIFICACAO = ["retificacao", "errata", "adendo"];

/** Campos atingidos por retificação ainda não revisada: propostas pendentes ligadas a um documento de retificação. */
export function atualizacoesPendentes(ficha: Pick<FichaV21, "propostas" | "documentos">): { documento: DocumentoOficial; campos: string[] }[] {
  return ficha.documentos.filter(d => TIPOS_RETIFICACAO.includes(d.tipo)).map(documento => ({
    documento,
    campos: [...new Set(ficha.propostas.filter(p => p.status === "pendente" && p.documento_id === documento.id).map(p => CAMPO_PUBLICADO[p.campo] ?? p.campo))],
  })).filter(a => a.campos.length);
}

/** Mesma regra do bloqueio no banco (fase B). Para ficha já publicada, serve só de sinalização. */
export function pendenciasPublicacao(ficha: Pick<FichaV21, "restricao_ies" | "elegibilidade" | "propostas" | "abrangencia">): Pendencia[] {
  const p: Pendencia[] = [];
  const conflitos = ficha.elegibilidade.filter(l => l.estado === "conflito_documental").length;
  const propostas = ficha.elegibilidade.filter(l => l.status === "proposto").length;
  const sugestoes = ficha.propostas.filter(x => x.campo === "restricao_ies_sugerida" && x.status === "pendente").length;
  const problemas = ficha.elegibilidade.map(l => problemaCombinacao(l.tipo_participante, l.natureza)?.codigo);
  const invalidas = problemas.filter(c => c === "combinacao_invalida").length;
  const ictSemNatureza = problemas.filter(c => c === "natureza_desconhecida").length;
  if (invalidas) p.push({ codigo: "combinacao_invalida", texto: `${invalidas} classificação(ões) de ICT privada com fins lucrativos: combinação inexistente na lei (${BASE_LEGAL_ICT}). Reclassifique, mantendo a evidência original.` });
  if (ictSemNatureza) p.push({ codigo: "ict_natureza_desconhecida", texto: `${ictSemNatureza} classificação(ões) de ICT com natureza não definida: informe pública ou privada sem fins lucrativos.` });
  if (ficha.restricao_ies === "pendente_conflito") p.push({ codigo: "restricao_em_conflito", texto: "Restrição para IES em conflito entre documentos oficiais." });
  if (conflitos) p.push({ codigo: "conflito_documental", texto: `${conflitos} classificação(ões) de elegibilidade com conflito documental aberto.` });
  if (propostas) p.push({ codigo: "elegibilidade_nao_revisada", texto: `${propostas} classificação(ões) de elegibilidade ainda não revisada(s).` });
  if (sugestoes) p.push({ codigo: "proposta_pendente", texto: `${sugestoes} proposta(s) de restrição para IES aguardando revisão.` });
  if (ficha.restricao_ies == null && (ficha.elegibilidade.length || ficha.propostas.some(x => x.campo === "restricao_ies_sugerida")))
    p.push({ codigo: "restricao_vazia", texto: "Restrição para IES em branco, embora o documento trate do tema." });
  if (ficha.abrangencia == null) p.push({ codigo: "abrangencia_ausente", texto: "Abrangência não definida." });
  return p;
}

// ---------------------------------------------------------------- decisões da curadoria

export interface Decisao { acao: "aceitar" | "editar" | "rejeitar"; valorEditado?: string; rodadaId?: string; curador: string; executadoPor?: string; quando?: string }

/**
 * Aceitar, editar ou rejeitar UMA proposta do coletor. O valor publicado só muda em aceitar e editar,
 * e sempre fica registrado quem aprovou e quem executou. A proposta nunca sobrescreve sozinha.
 */
export function decidirProposta(ficha: FichaV21, propostaId: string, d: Decisao): FichaV21 {
  const proposta = ficha.propostas.find(p => p.id === propostaId);
  if (!proposta) throw new Error("Proposta não encontrada.");
  if (proposta.status !== "pendente") throw new Error("Esta proposta já foi revisada.");
  if (!d.curador.trim()) throw new Error("Decisão exige um curador identificado.");
  const quando = d.quando ?? new Date().toISOString();
  const valor = d.acao === "editar" ? d.valorEditado?.trim() ?? "" : proposta.valor ?? "";
  if (d.acao !== "rejeitar" && !valor) throw new Error("Informe o valor a publicar.");
  const campo = CAMPO_PUBLICADO[proposta.campo] ?? proposta.campo;
  let anterior: string | null = null;
  let proxima: FichaV21 = { ...ficha };

  if (d.acao !== "rejeitar") {
    if (proposta.campo === "restricao_ies_sugerida") {
      if (valor === "incompativel_juridicamente") throw new Error("Incompatibilidade jurídica não é um valor do campo publicado. Registre-a na matriz de elegibilidade e use Editar para escolher o resumo publicado.");
      if (!(valor in ROTULO_RESTRICAO)) throw new Error("Valor fora do vocabulário de restrição para IES.");
      anterior = ficha.restricao_ies;
      proxima.restricao_ies = valor;
    } else if (proposta.campo === "hora_limite_sugerida") {
      const candidatas = rodadasDeInscricao(ficha.rodadas);
      const alvo = d.rodadaId ? candidatas.find(r => r.id === d.rodadaId) : candidatas.length === 1 ? candidatas[0] : null;
      if (!alvo) throw new Error("Escolha a rodada a que este horário se refere.");
      anterior = alvo.hora_declarada ?? null;
      proxima.rodadas = ficha.rodadas.map(r => r.id === alvo.id ? { ...r, hora_declarada: valor, prazo_estado: "confirmado" as const, fuso_original: r.fuso_original ?? "horário de Brasília" } : r);
    } else throw new Error("Campo sem regra de publicação nesta tela.");
  } else {
    anterior = campo === "restricao_ies" ? ficha.restricao_ies : null;
  }
  proxima.propostas = ficha.propostas.map(p => p.id === propostaId
    ? { ...p, status: d.acao === "aceitar" ? "aprovado" as const : d.acao === "editar" ? "editado" as const : "descartado" as const, revisado_por: d.curador, revisado_em: quando }
    : p);
  proxima.historico = [...ficha.historico, {
    quando, campo, acao: d.acao, anterior, novo: d.acao === "rejeitar" ? anterior : valor,
    aprovado_por: d.curador, executado_por: d.executadoPor ?? d.curador,
  }];
  return proxima;
}

/** Confirma uma classificação. Conflito aberto e estado sem evidência não são confirmáveis como resolvidos. */
export function confirmarElegibilidade(ficha: FichaV21, id: string, curador: string, quando = new Date().toISOString()): FichaV21 {
  const linha = ficha.elegibilidade.find(l => l.id === id);
  if (!linha) throw new Error("Classificação não encontrada.");
  if (!curador.trim()) throw new Error("Confirmação exige um curador identificado.");
  const problema = problemaCombinacao(linha.tipo_participante, linha.natureza);
  if (problema && problema.codigo !== "natureza_fora_do_padrao") throw new Error(problema.texto);
  if (problema && !linha.evidencias.length) throw new Error(problema.texto);
  if (["permitido", "proibido", "condicionado", "incompativel_juridicamente"].includes(linha.estado) && !linha.evidencias.length)
    throw new Error("Sem evidência oficial não há o que confirmar.");
  if (linha.estado === "conflito_documental" && evidenciasDivergentes(linha).length < 2)
    throw new Error("Conflito documental exige duas evidências divergentes.");
  return {
    ...ficha,
    elegibilidade: ficha.elegibilidade.map(l => l.id === id ? { ...l, status: "confirmado" as const, confirmado_por: curador, confirmado_em: quando } : l),
    historico: [...ficha.historico, { quando, campo: `elegibilidade: ${ROTULO_TIPO[linha.tipo_participante]}, ${ROTULO_PAPEL[linha.papel]}, ${ROTULO_NATUREZA[linha.natureza]}`, acao: "confirmar", anterior: "proposto", novo: ROTULO_ESTADO[linha.estado], aprovado_por: curador, executado_por: curador }],
  };
}

// ---------------------------------------------------------------- catálogo público

export interface FiltrosCatalogo {
  busca: string; situacao: SituacaoChamada | "todas"; abrangencia: string; visao: "nacional" | "es";
  tipo: TipoParticipante | "todos"; natureza: Natureza | "todas"; papel: Papel | "todos"; incluirCondicionadas: boolean;
}
export const FILTROS_PADRAO: FiltrosCatalogo = { busca: "", situacao: "todas", abrangencia: "todas", visao: "es", tipo: "todos", natureza: "todas", papel: "todos", incluirCondicionadas: true };
const semAcento = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("pt-BR");

/**
 * Só publicados. Com perfil escolhido, entram apenas chamadas em que a curadoria confirmou "permitido"
 * (e "condicionado", se pedido). As demais vão para "semInformacao": aparecem contadas, nunca como elegíveis.
 */
export function filtrarCatalogo(fichas: FichaV21[], f: FiltrosCatalogo, agora = Date.now()): { lista: FichaV21[]; semInformacao: FichaV21[]; aviso: string | null } {
  // perfil que a lei não admite: não é "sem resultado", é uma pergunta inválida
  const invalido = f.tipo !== "todos" && f.natureza !== "todas" ? problemaCombinacao(f.tipo, f.natureza) : null;
  if (invalido?.codigo === "combinacao_invalida") return { lista: [], semInformacao: [], aviso: invalido.texto };
  const busca = semAcento(f.busca.trim());
  const base = fichas.filter(e => e.status_curadoria === "publicado"
    && (f.visao === "es" ? aceitaUf(e, "ES") : ufsExigidas(e) == null)
    && (f.abrangencia === "todas" || e.abrangencia === f.abrangencia)
    && (f.situacao === "todas" || situacaoDaChamada(e, agora).situacao === f.situacao)
    && (!busca || semAcento([e.titulo, e.numero, e.fonte.nome, ...e.areas].join(" ")).includes(busca)));
  const ordenar = (l: FichaV21[]) => f.visao === "es"
    ? [...l].sort((a, b) => Number(b.fonte.slug === "fapes") - Number(a.fonte.slug === "fapes")) : l;
  if (f.tipo === "todos") return { lista: ordenar(base), semInformacao: [], aviso: null };
  const perfil: PerfilParticipante = { tipo: f.tipo, natureza: f.natureza === "todas" ? null : f.natureza, papel: f.papel === "todos" ? null : f.papel };
  const aceitas: RespostaPerfil[] = f.incluirCondicionadas ? ["permitido", "condicionado"] : ["permitido"];
  return {
    lista: ordenar(base.filter(e => aceitas.includes(respostaParaPerfil(e, perfil)))),
    semInformacao: base.filter(e => ["sem_informacao", "em_esclarecimento"].includes(respostaParaPerfil(e, perfil))),
    aviso: null,
  };
}

/** Público elegível confirmado, em poucas palavras, para o cartão. */
export function publicoElegivel(ficha: Pick<FichaV21, "elegibilidade">): string[] {
  const tipos = [...new Set(ficha.elegibilidade.filter(l => l.status === "confirmado" && !semValor(l)).map(l => l.tipo_participante))];
  return tipos.flatMap(tipo => {
    const r = respostaParaPerfil(ficha, { tipo });
    return r === "permitido" ? [ROTULO_TIPO[tipo]] : r === "condicionado" ? [`${ROTULO_TIPO[tipo]} (sob condição)`] : [];
  });
}

/** E-mail e alerta a seguidor exigem, juntos, edital publicado e evento liberado. O envio em si não é do portal. */
export const podeAvisarSeguidor = (edital: { status_curadoria: string }, evento: { liberado: boolean }) =>
  edital.status_curadoria === "publicado" && evento.liberado === true;
