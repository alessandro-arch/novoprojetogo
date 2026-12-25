// Propostas de elegibilidade do coletor (oe_extracao, campo elegibilidade_participante): leitura e regras puras.
// Nada aqui grava: a decisão humana é o único caminho para a matriz definitiva (contrato v2.2).
import {
  problemaCombinacao, ROTULO_ESTADO, ROTULO_NATUREZA, ROTULO_PAPEL, ROTULO_TIPO,
  type Elegibilidade, type EstadoElegibilidade, type Forma, type Natureza, type Papel, type TipoParticipante,
} from "./operon-v21";

export const CAMPO_ELEGIBILIDADE = "elegibilidade_participante";

export interface EditalDaProposta {
  id: string; numero: string | null; ano: number | null; titulo: string; status_curadoria: string; url_oficial: string | null;
  oe_fonte: { slug: string; nome: string } | null;
  oe_documento?: DocumentoRegistrado[];
}
export interface DocumentoRegistrado { id: string; edital_id: string; rotulo: string; url: string; versao: number; formato: string; tipo: string }
export interface LinhaExtracaoElegibilidade {
  id: string; edital_id: string; campo: string; valor: string | null; trecho_origem: string | null; url_origem: string | null;
  documento_id?: string | null; pagina: number | null; confianca: string | null; status: string; created_at?: string | null; oe_edital?: EditalDaProposta | null;
}
export interface DocRef { legenda: string; url: string | null; versao: string | null; id?: string | null; formato?: string | null }
export interface PropostaElegibilidade {
  id: string; edital_id: string;
  tipo_participante: TipoParticipante; papel: Papel; natureza: Natureza; forma: Forma | null; estado: EstadoElegibilidade;
  condicao: string | null; territorio: string | null; evidencia: string; confianca: string | null;
  pendencia: string | null; observacao: string | null; condicoes_aplicaveis: string[];
  documento: DocRef | null; retificacoes: DocRef[]; pagina: number | null; item?: string | null; documento_id?: string | null; trecho_literal?: string | null; distincao?: string | null; identificacao?: string | null;
}
export type Leitura = { ok: true; proposta: PropostaElegibilidade } | { ok: false; id: string; edital_id: string; erro: string; bruto: string | null };

const texto = (v: unknown) => typeof v === "string" && v.trim() ? v.trim() : null;
/** Só endereço https vira link: o conteúdo da proposta é dado, não é confiável como destino. */
export const urlSegura = (v: unknown) => { const t = texto(v); return t && /^https:\/\/[^\s"'<>]+$/i.test(t) ? t : null; };
const docRef = (v: unknown): DocRef | null => {
  if (!v || typeof v !== "object") return null;
  const d = v as Record<string, unknown>;
  const legenda = texto(d.legenda);
  return legenda ? { legenda, url: urlSegura(d.url), versao: typeof d.versao === "number" ? String(d.versao) : texto(d.versao), id: texto(d.id), formato: texto(d.formato) } : null;
};

/** Resolve somente IDs reais pertencentes ao edital, inclusive os IDs recebidos no JSON. */
export function documentoDaLinha(l: LinhaExtracaoElegibilidade, id: unknown): DocRef | null {
  const d = l.oe_edital?.oe_documento?.find(d => d.id === id && d.edital_id === l.edital_id);
  return d ? { id: d.id, legenda: d.rotulo, url: urlSegura(d.url), versao: String(d.versao), formato: d.formato } : null;
}

/** Interpreta o JSON de `valor`. Vocabulário fora do contrato não é adivinhado: a linha volta como ilegível, com o conteúdo bruto. */
export function lerProposta(l: LinhaExtracaoElegibilidade): Leitura {
  const falha = (erro: string): Leitura => ({ ok: false, id: l.id, edital_id: l.edital_id, erro, bruto: l.valor });
  let v: Record<string, unknown>;
  try { v = JSON.parse(l.valor ?? ""); } catch { return falha("O conteúdo da proposta não é um JSON válido."); }
  if (!v || typeof v !== "object" || Array.isArray(v)) return falha("A proposta não traz uma classificação individual.");
  const campos: [string, Record<string, string>][] = [["tipo_participante", ROTULO_TIPO], ["papel", ROTULO_PAPEL], ["natureza", ROTULO_NATUREZA], ["estado", ROTULO_ESTADO]];
  for (const [campo, vocabulario] of campos)
    if (typeof v[campo] !== "string" || !((v[campo] as string) in vocabulario)) return falha(`Valor de "${campo}" fora do vocabulário do contrato: ${JSON.stringify(v[campo] ?? null)}.`);
  const forma = texto(v.forma);
  if (forma && !["direta", "condicionada", "proibida"].includes(forma)) return falha(`Valor de "forma" fora do vocabulário do contrato: ${JSON.stringify(forma)}.`);
  return { ok: true, proposta: {
    id: l.id, edital_id: l.edital_id,
    tipo_participante: v.tipo_participante as TipoParticipante, papel: v.papel as Papel, natureza: v.natureza as Natureza,
    forma: forma as Forma | null, estado: v.estado as EstadoElegibilidade,
    trecho_literal: texto(v.trecho), distincao: texto(v.distincao), identificacao: texto(v.identificacao),
    condicao: texto(v.condicao), territorio: texto(v.territorio), evidencia: texto(v.evidencia) ?? texto(v.trecho) ?? texto(l.trecho_origem) ?? "",
    confianca: texto(v.confianca) ?? l.confianca, pendencia: texto(v.pendencia), observacao: texto(v.observacao),
    condicoes_aplicaveis: Array.isArray(v.condicoes_aplicaveis) ? v.condicoes_aplicaveis.map(texto).filter((t): t is string => !!t) : [],
    documento: documentoDaLinha(l, l.documento_id ?? (v.documento as Record<string, unknown>)?.id ?? v.documento_id) ?? docRef(v.documento) ?? (urlSegura(l.url_origem) ? { legenda: "Documento oficial", url: urlSegura(l.url_origem), versao: null } : null),
    retificacoes: Array.isArray(v.retificacoes_consideradas) ? v.retificacoes_consideradas.map(docRef).filter((d): d is DocRef => !!d) : [],
    pagina: l.pagina ?? (typeof v.pagina === "number" ? v.pagina : null), item: texto(v.item), documento_id: documentoDaLinha(l, l.documento_id ?? (v.documento as Record<string, unknown>)?.id ?? v.documento_id)?.id ?? null,
  } };
}

// ---------------------------------------------------------------- contagem

export type GrupoProposta = "permitida" | "condicionada" | "pendente" | "restritiva";
export const grupoDaProposta = (p: Pick<PropostaElegibilidade, "estado">): GrupoProposta =>
  p.estado === "permitido" ? "permitida" : p.estado === "condicionado" ? "condicionada"
    : p.estado === "proibido" || p.estado === "incompativel_juridicamente" ? "restritiva" : "pendente";
export function resumoPropostas(ps: PropostaElegibilidade[]) {
  const r = { total: ps.length, permitida: 0, condicionada: 0, pendente: 0, restritiva: 0, editais: new Set(ps.map(p => p.edital_id)).size };
  ps.forEach(p => { r[grupoDaProposta(p)] += 1; });
  return r;
}

// ---------------------------------------------------------------- leitura do que o documento diz

export type Parceria = "obrigatoria" | "opcional";
/** Classifica UM texto. Sem menção expressa não há resposta: nunca se presume obrigatória nem opcional. */
export function tipoParceria(t: string | null | undefined): Parceria | null {
  if (!t) return null;
  if (/parceria[^.;]*obrigat|obrigat[^.;]*parceria|necessariamente em parceria/i.test(t)) return "obrigatoria";
  if (/opcional|facultativ|individual ou em parceria/i.test(t)) return "opcional";
  return null;
}
/** Parceria declarada na própria classificação. "indefinida" = papel de parceira sem o documento dizer se é exigida. */
export function parceriaDaLinha(p: Pick<PropostaElegibilidade, "condicao" | "pendencia" | "observacao" | "papel">): Parceria | "indefinida" | null {
  const achada = [p.condicao, p.pendencia, p.observacao].map(tipoParceria).find(Boolean);
  return achada ?? (p.papel === "parceira" ? "indefinida" : null);
}

/** Quem é a "outra": só vale o que o registro diz expressamente. */
export function identificacaoExplicita(p: Pick<PropostaElegibilidade, "tipo_participante" | "observacao" | "evidencia">): string | null {
  if (p.tipo_participante !== "outra") return null;
  if (/cooperativa/i.test(`${p.observacao ?? ""} ${p.evidencia}`)) return "Cooperativa";
  return p.observacao?.split(/[—;:.]/)[0].trim() || null;
}

export type Esfera = "federal" | "estadual" | "municipal";
const PADRAO_ESFERA: Record<Esfera, RegExp> = { federal: /p[úu]blicas? federa(l|is)/i, estadual: /p[úu]blicas? estadua(l|is)/i, municipal: /p[úu]blicas? municipa(l|is)/i };
/** Esferas públicas que o registro cita expressamente. Vazio = a exigência não distingue esfera e não pode ser estendida a nenhuma. */
export function esferasCitadas(p: Pick<PropostaElegibilidade, "natureza" | "observacao" | "evidencia" | "condicao">): Esfera[] {
  if (p.natureza !== "publica") return [];
  const t = [p.observacao, p.evidencia, p.condicao].filter(Boolean).join(" ");
  return (Object.keys(PADRAO_ESFERA) as Esfera[]).filter(e => PADRAO_ESFERA[e].test(t));
}

export const papelPendente = (p: Pick<PropostaElegibilidade, "pendencia">) => /papel/i.test(p.pendencia ?? "");

export interface Contrapartida {
  /** desconhecida = a proposta não trata do tema. Não é o mesmo que "não exigida". */
  situacao: "obrigatoria" | "mencionada" | "nao_exigida" | "desconhecida";
  modalidade: string | null; declaracoes: string[]; criterios: string[]; percentuais: string[];
}
const CRITERIO = /calculad|faturamento|^limites?\s*:|resultado operacional|ativo total/i;
/** Contrapartida a partir das condições que a proposta lista para a chamada. Percentual só existe se o texto o declarar. */
export function contrapartida(condicoes: string[]): Contrapartida {
  const sobre = condicoes.filter(c => /contrapartida/i.test(c));
  const dispensa = sobre.some(c => /n[ãa]o (h[áa]|exige|ser[áa] exigida)|sem (exig[êe]ncia de )?contrapartida|dispensad/i.test(c));
  const criterios = condicoes.filter(c => CRITERIO.test(c) && (/contrapartida/i.test(c) || sobre.length > 0));
  const declaracoes = sobre.filter(c => !/^limites?\s*:/i.test(c));
  const percentuais = declaracoes.flatMap(c => c.match(/contrapartida[^.;]*?\bde\s+\d+(?:,\d+)?\s?%/gi) ?? []);
  const junto = declaracoes.join(" ");
  return {
    situacao: !sobre.length ? "desconhecida" : dispensa ? "nao_exigida" : /obrigat/i.test(junto) ? "obrigatoria" : "mencionada",
    modalidade: /financeira/i.test(junto) && !/n[ãa]o financeira/i.test(junto) ? "Financeira" : /econ[ôo]mica|n[ãa]o financeira/i.test(junto) ? "Econômica" : null,
    declaracoes, criterios, percentuais,
  };
}

// ---------------------------------------------------------------- decisão humana

export interface Correcao {
  tipo_participante: TipoParticipante; papel: Papel; natureza: Natureza; estado: EstadoElegibilidade;
  condicao: string; territorio: string;
  /** O curador declara que conferiu o papel no documento oficial. Só é pedido quando o coletor deixou o papel em aberto. */
  papelConferido: boolean;
}
export const correcaoInicial = (p: PropostaElegibilidade): Correcao => ({
  tipo_participante: p.tipo_participante, papel: p.papel, natureza: p.natureza, estado: p.estado,
  condicao: p.condicao ?? "", territorio: p.territorio ?? "", papelConferido: false,
});
const ESTADOS_CONCLUSIVOS: EstadoElegibilidade[] = ["permitido", "condicionado", "proibido", "incompativel_juridicamente"];
const FORMA_DO_ESTADO: Partial<Record<EstadoElegibilidade, Forma>> = { permitido: "direta", condicionado: "condicionada", proibido: "proibida" };

/** O que impede a classificação de entrar na matriz definitiva. Lista vazia = pode ser aprovada. */
export function bloqueios(p: PropostaElegibilidade, c: Correcao = correcaoInicial(p)): string[] {
  const b: string[] = [];
  if (c.papel === "parceira" && /(?:pesquisadores|integrantes|membros)[^.;]*equipe|equipe[^.;]*vinculad/i.test(p.trecho_literal ?? p.evidencia))
    b.push("Vínculo de integrante da equipe não comprova parceria institucional. Exige evidência específica do papel de parceira.");
  if (!p.evidencia.trim()) b.push("Sem evidência documental: não há o que confirmar.");
  const problema = problemaCombinacao(c.tipo_participante, c.natureza);
  if (problema && problema.codigo !== "natureza_fora_do_padrao") b.push(problema.texto);
  if (papelPendente(p) && !c.papelConferido) b.push("Papel não confirmado no documento. Classificação sem papel confirmado não entra na matriz definitiva.");
  if (c.estado === "pendente_analise") b.push("Análise pendente não é uma classificação: defina o estado conforme o documento ou rejeite a proposta.");
  if (c.tipo_participante !== "pesquisador" && c.tipo_participante !== "ict" && c.natureza === "nao_informado" && ESTADOS_CONCLUSIVOS.includes(c.estado))
    b.push("Natureza jurídica não confirmada: informe a natureza que o documento declara.");
  if (c.estado === "condicionado" && !c.condicao.trim()) b.push("Participação condicionada exige a condição descrita.");
  if (c.tipo_participante === "outra" && !identificacaoExplicita({ ...p, tipo_participante: "outra" })) b.push("Tipo \"Outra\" exige identificação explícita de quem é o participante.");
  return b;
}

export type AcaoProposta = "aprovar" | "corrigir" | "rejeitar";
export interface DecisaoElegibilidade {
  proposta_id: string; acao: AcaoProposta; status: "aprovado" | "editado" | "descartado";
  /** Linha da matriz definitiva. Rejeição não gera linha. */
  linha: Elegibilidade | null;
  aprovado_por: string; quando: string;
}

/** Aprovar (como proposto), corrigir (com os valores da curadoria) ou rejeitar UMA proposta. Só isto alimenta a matriz. */
export function decidirElegibilidade(p: PropostaElegibilidade, acao: AcaoProposta, curador: string, correcao?: Correcao, quando = new Date().toISOString()): DecisaoElegibilidade {
  if (!curador.trim()) throw new Error("Decisão exige um curador identificado.");
  if (acao === "rejeitar") return { proposta_id: p.id, acao, status: "descartado", linha: null, aprovado_por: curador, quando };
  if (acao === "corrigir" && !correcao) throw new Error("Informe a correção.");
  const c = acao === "corrigir" ? correcao! : correcaoInicial(p);
  const impedimentos = bloqueios(p, c);
  if (impedimentos.length) throw new Error(impedimentos[0]);
  const id = `prop-${p.id}`;
  return { proposta_id: p.id, acao, status: acao === "aprovar" ? "aprovado" : "editado", aprovado_por: curador, quando, linha: {
    id, edital_id: p.edital_id, tipo_participante: c.tipo_participante, papel: c.papel, natureza: c.natureza,
    forma: FORMA_DO_ESTADO[c.estado] ?? null, estado: c.estado, condicao: c.condicao.trim() || null, territorio: c.territorio.trim() || null,
    status: "confirmado", confirmado_por: curador, confirmado_em: quando,
    evidencias: [{ id: `${id}-ev`, elegibilidade_id: id, documento_id: p.documento_id ?? null, versao: p.documento?.versao ?? null, item: p.item ?? null,
      pagina: p.pagina?.toString() ?? null, url: p.documento?.url ?? null, trecho: p.evidencia, divergente: false }],
  } };
}

/** A proposta vista como linha "proposto": serve para provar que ela não conta em nenhum filtro de elegibilidade confirmada. */
export const comoLinhaProposta = (p: PropostaElegibilidade): Elegibilidade => ({
  id: `prop-${p.id}`, edital_id: p.edital_id, tipo_participante: p.tipo_participante, papel: p.papel, natureza: p.natureza,
  forma: p.forma, estado: p.estado, condicao: p.condicao, territorio: p.territorio, status: "proposto", confirmado_por: null, confirmado_em: null, evidencias: [],
});

export interface GrupoEdital { edital: EditalDaProposta; propostas: PropostaElegibilidade[]; ilegiveis: Extract<Leitura, { ok: false }>[] }
/** Agrupa as linhas lidas por edital, na ordem em que chegam. */
export function agruparPorEdital(linhas: LinhaExtracaoElegibilidade[]): GrupoEdital[] {
  const grupos = new Map<string, GrupoEdital>();
  for (const l of linhas) {
    if (l.campo !== CAMPO_ELEGIBILIDADE || l.status !== "pendente") continue;
    try { if (JSON.parse(l.valor ?? "")?.superado === true) continue; } catch { /* Exibir como ilegível. */ }
    const edital = l.oe_edital ?? { id: l.edital_id, numero: null, ano: null, titulo: "Edital não identificado", status_curadoria: "rascunho", url_oficial: null, oe_fonte: null };
    if (!grupos.has(l.edital_id)) grupos.set(l.edital_id, { edital, propostas: [], ilegiveis: [] });
    const lido = lerProposta(l);
    if (lido.ok === true) grupos.get(l.edital_id)!.propostas.push(lido.proposta);
    else grupos.get(l.edital_id)!.ilegiveis.push(lido as Extract<Leitura, { ok: false }>);
  }
  return [...grupos.values()];
}
