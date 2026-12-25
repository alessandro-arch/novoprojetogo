// Ficha da prévia v2.2: leitura das propostas vigentes do Hermes em oe_extracao, de qualquer fonte.
// Regras puras, sem escrita: usar uma sugestão só a leva para a revisão em tela; não aprova, não salva e não publica.
import { ROTULO_PROPOSTA_RESTRICAO, ROTULO_RESTRICAO } from "./operon-v21";
import { lerProposta, bloqueios, type LinhaExtracaoElegibilidade } from "./operon-propostas-elegibilidade";
import type { CampoIA, SugestoesIA } from "./operon-ia";

export type SecaoId = "resumo_tldr" | "requisitos_ies" | "restricao_ies" | "matriz" | "contrapartida" | "abrangencia" | "cronograma" | "textos" | "outros";
export type Destino = "resumo_tldr" | "objetivo" | "quem_pode" | "recursos" | "requisitos_ies" | "restricao_ies" | "contrapartida" | "abrangencia"
  | "publicado_em" | "prazo_fim" | "hora_declarada" | "resultado_em" | "rodadas";
export type Origem = "hermes" | "ia";

export interface LinhaFicha {
  id: string; edital_id: string; campo: string; valor: string | null; trecho_origem: string | null; url_origem: string | null;
  documento_id: string | null; pagina: number | null; confianca: string | null; status: string; created_at: string | null; revisado_por?: string | null; revisado_em?: string | null; origem?: Origem;
}
export interface EditalFicha {
  id: string; numero: string | null; ano: number | null; titulo: string; status_curadoria: string; situacao: string | null; url_oficial: string | null;
  publicado_em: string | null; objetivo: string | null; recursos: string | null; quem_pode: string | null; contrapartida: string | null;
  requisitos_ies: string | null; restricao_ies: string | null; abrangencia: string | null; resumo_tldr: string | null;
  oe_fonte: { slug: string; nome: string } | null;
}
export interface RodadaFicha { id: string; edital_id: string; ordem: number; abertura: string | null; prazo_fim: string | null; resultado_em: string | null; texto_original?: string | null }
export interface DocumentoFicha { id: string; edital_id: string; rotulo: string; tipo: string; url: string; versao: number; formato: string }

/** proposta: vai para um campo da ficha; apoio: só informa; estruturado: revisão individual própria; resumo_coletor: agregado que a tela não usa. */
type Papel = "proposta" | "apoio" | "estruturado" | "resumo_coletor";
export interface DefCampo { secao: SecaoId; rotulo: string; papel: Papel; destino?: Destino; legado?: boolean }

/** Nomes reais de `oe_extracao.campo`. Campo fora desta lista aparece em "Outros campos", sem ser descartado nem adivinhado. */
export const CAMPOS_HERMES: Record<string, DefCampo> = {
  resumo_tldr: { secao: "resumo_tldr", rotulo: "Resumo (TL;DR)", papel: "proposta", destino: "resumo_tldr" },
  requisitos_ies: { secao: "requisitos_ies", rotulo: "Da Instituição de Ensino Superior", papel: "proposta", destino: "requisitos_ies" },
  restricao_ies_sugerida: { secao: "restricao_ies", rotulo: "Restrição para IES", papel: "proposta", destino: "restricao_ies" },
  base_legal_ict: { secao: "restricao_ies", rotulo: "Base legal da definição de ICT", papel: "apoio" },
  elegibilidade_participante: { secao: "matriz", rotulo: "Classificação de participante", papel: "estruturado" },
  elegibilidade_participantes_sugerida: { secao: "matriz", rotulo: "Resumo do coletor", papel: "resumo_coletor" },
  elegibilidade_participantes_confirmada: { secao: "matriz", rotulo: "Resumo do coletor", papel: "resumo_coletor" },
  contrapartida_estruturada: { secao: "contrapartida", rotulo: "Contrapartida estruturada", papel: "estruturado" },
  contrapartida: { secao: "contrapartida", rotulo: "Contrapartida em texto (formato legado)", papel: "proposta", destino: "contrapartida", legado: true },
  abrangencia: { secao: "abrangencia", rotulo: "Abrangência", papel: "proposta", destino: "abrangencia" },
  elegibilidade_territorial: { secao: "abrangencia", rotulo: "Elegibilidade territorial", papel: "apoio" },
  elegibilidade_territorial_confap: { secao: "abrangencia", rotulo: "Elegibilidade territorial (CONFAP)", papel: "apoio" },
  publicado_em: { secao: "cronograma", rotulo: "Data de publicação", papel: "proposta", destino: "publicado_em" },
  prazo_submissao: { secao: "cronograma", rotulo: "Prazo de submissão", papel: "proposta", destino: "prazo_fim" },
  hora_limite_sugerida: { secao: "cronograma", rotulo: "Horário limite da submissão", papel: "proposta", destino: "hora_declarada" },
  prazo_resultado_preliminar: { secao: "cronograma", rotulo: "Resultado preliminar", papel: "proposta", destino: "resultado_em" },
  prazo_recurso: { secao: "cronograma", rotulo: "Prazo de recurso", papel: "apoio" },
  rodadas_ia: { secao: "cronograma", rotulo: "Datas das rodadas", papel: "proposta", destino: "rodadas" },
  objetivo: { secao: "textos", rotulo: "Objetivo", papel: "proposta", destino: "objetivo" },
  quem_pode: { secao: "textos", rotulo: "Quem pode participar", papel: "proposta", destino: "quem_pode" },
  recursos: { secao: "textos", rotulo: "Recursos", papel: "proposta", destino: "recursos" },
  valor_total: { secao: "textos", rotulo: "Valor total", papel: "apoio" },
};
export const defCampo = (campo: string): DefCampo => CAMPOS_HERMES[campo] ?? { secao: "outros", rotulo: campo, papel: "apoio" };

export const SECOES: { id: SecaoId; titulo: string }[] = [
  { id: "resumo_tldr", titulo: "Resumo (TL;DR)" },
  { id: "requisitos_ies", titulo: "Requisitos institucionais" },
  { id: "restricao_ies", titulo: "Restrição para IES" },
  { id: "matriz", titulo: "Matriz de participantes" },
  { id: "contrapartida", titulo: "Contrapartida" },
  { id: "abrangencia", titulo: "Abrangência" },
  { id: "cronograma", titulo: "Cronograma" },
  { id: "textos", titulo: "Demais campos da ficha" },
  { id: "outros", titulo: "Outros campos enviados pelo Hermes" },
];
const ABRANGENCIA: Record<string, string> = { estadual: "Estadual", nacional: "Nacional", internacional: "Internacional" };
/** Declaração literal de cobertura do país inteiro, como a Finep publica ("Todo Brasil"). É o mesmo dado no vocabulário da ficha, não uma inferência. */
const PAIS_INTEIRO = /^todo (?:o )?(?:brasil|territ[óo]rio nacional)\.?$/i;
export const abrangenciaNormalizada = (v: string) => PAIS_INTEIRO.test(v.trim()) ? "nacional" : v;
export const ROTULO_STATUS: Record<string, string> = { pendente: "Aguardando revisão", aprovado: "Aprovada pela curadoria", editado: "Editada pela curadoria", descartado: "Rejeitada pela curadoria" };

const limpo = (v: string | null | undefined) => (v ?? "").trim();
/** O coletor antigo cortava textos e terminava com reticências. */
export const cortado = (v: string | null | undefined) => /(\.\.\.|…)$/.test(limpo(v));
const vazioOuCortado = (v: string | null | undefined) => !limpo(v) || cortado(v);
const instante = (v: string | null) => { const t = Date.parse(v ?? ""); return Number.isNaN(t) ? 0 : t; };
export function superadaNoJson(l: { valor: string | null }) {
  if (!limpo(l.valor).startsWith("{")) return false;
  try { return (JSON.parse(l.valor!) as { superado?: unknown })?.superado === true; } catch { return false; }
}
/** Ids apontados como sucessora por registros superados, inclusive dentro de JSON aninhado em texto. */
function sucessorasDe(superadas: { valor: string | null }[]) {
  const ids = new Set<string>();
  for (const l of superadas) for (const m of (l.valor ?? "").matchAll(/sucessora_id[\\"]*\s*:\s*[\\"]*([0-9a-f]{8}-[0-9a-f-]{27})/gi)) ids.add(m[1].toLowerCase());
  return ids;
}
/** Entre candidatas ao mesmo campo, vale a sucessora indicada pelo histórico; sem indicação, a mais recente. */
function escolherCorrente<T extends { id: string; created_at: string | null }>(candidatas: T[], sucessoras: Set<string>): T | null {
  const ordenadas = [...candidatas].sort((a, b) => instante(b.created_at) - instante(a.created_at));
  return ordenadas.find(l => sucessoras.has(l.id.toLowerCase())) ?? ordenadas[0] ?? null;
}

/**
 * Revisão corrente: rejeitadas saem; marcadas como superadas no JSON ficam só no histórico; em campo de valor único,
 * vale a sucessora indicada (ou a proposta mais recente) e as demais viram histórico. Classificações e contrapartidas estruturadas são várias por edital.
 */
export function separarVigentes(linhas: LinhaFicha[]) {
  const vigentes: LinhaFicha[] = [], superadas: LinhaFicha[] = [];
  const grupos = new Map<string, LinhaFicha[]>();
  for (const l of [...linhas].sort((a, b) => instante(b.created_at) - instante(a.created_at))) {
    if (l.status === "descartado") continue;
    const def = defCampo(l.campo);
    if (superadaNoJson(l)) { superadas.push(l); continue; }
    if (def.papel === "estruturado" || def.papel === "resumo_coletor") { vigentes.push(l); continue; }
    const chave = def.destino ?? l.campo;
    grupos.set(chave, [...(grupos.get(chave) ?? []), l]);
  }
  const sucessoras = sucessorasDe(superadas);
  for (const grupo of grupos.values()) {
    const corrente = escolherCorrente(grupo, sucessoras)!;
    vigentes.push(corrente);
    superadas.push(...grupo.filter(l => l !== corrente));
  }
  const ordem = (a: LinhaFicha, b: LinhaFicha) => instante(b.created_at) - instante(a.created_at);
  return { vigentes: vigentes.sort(ordem), superadas: superadas.sort(ordem) };
}

// ---------------------------------------------------------------- texto legível e tela de curadoria

const pareceJson = (t: string) => /^[[{]/.test(t);
/** Texto que uma pessoa lê. JSON nunca é devolvido: abre o envelope (valor, conteudo ou texto) e, sem texto dentro, devolve null. */
export function textoLegivel(valor: string | null | undefined, nivel = 0): string | null {
  const t = limpo(valor);
  if (!pareceJson(t)) return t;
  let v: unknown;
  try { v = JSON.parse(t); } catch { try { v = JSON.parse(t.replace(/[.\s]+$/, "")); } catch { return null; } }
  if (!v || typeof v !== "object" || Array.isArray(v) || nivel > 3) return null;
  for (const k of ["valor", "conteudo", "texto"]) {
    const interno = (v as Record<string, unknown>)[k];
    if (typeof interno === "string" && limpo(interno)) return textoLegivel(interno, nivel + 1);
  }
  return null;
}
/** Trecho de origem legível; o coletor já gravou JSON cortado nesta coluna, de onde só o texto é aproveitado. */
export function trechoLegivel(trecho: string | null | undefined): string {
  const t = limpo(trecho);
  if (!pareceJson(t)) return t;
  const inteiro = textoLegivel(t);
  if (inteiro) return inteiro;
  const m = /"(?:texto|conteudo|valor)"\s*:\s*"((?:[^"\\]|\\.)*)"/.exec(t);
  if (!m) return "";
  try { return limpo(JSON.parse(`"${m[1]}"`)); } catch { return ""; }
}

export interface LinhaCuradoria { id: string; campo: string; valor: string | null; trecho_origem: string | null; confianca: string | null; status: string; created_at: string | null }
export interface ItemHistorico<T> { linha: T; texto: string; trecho: string; motivo: string }
export interface ExtracaoCuradoria<T> {
  corrente: T | null; texto: string; trecho: string;
  /** Só texto legível de proposta corrente pode ir para a ficha. */ aplicavel: boolean; motivo: string | null;
  historico: ItemHistorico<T>[];
}
/**
 * Tela de curadoria: por campo, a proposta corrente (nunca superada nem rejeitada), em texto legível, e o histórico à parte.
 * Vale para qualquer fonte e qualquer campo textual de oe_extracao.
 */
export function extracoesDaCuradoria<T extends LinhaCuradoria>(linhas: T[]): Record<string, ExtracaoCuradoria<T>> {
  const porCampo = new Map<string, T[]>();
  for (const l of linhas) porCampo.set(l.campo, [...(porCampo.get(l.campo) ?? []), l]);
  const resultado: Record<string, ExtracaoCuradoria<T>> = {};
  for (const [campo, grupo] of porCampo) {
    const superadas = grupo.filter(superadaNoJson), rejeitadas = grupo.filter(l => !superadaNoJson(l) && l.status === "descartado");
    const candidatas = grupo.filter(l => !superadas.includes(l) && !rejeitadas.includes(l));
    const corrente = escolherCorrente(candidatas, sucessorasDe(superadas));
    const lido = corrente ? textoLegivel(corrente.valor) : null;
    const item = (linha: T, motivo: string): ItemHistorico<T> => ({ linha, texto: textoLegivel(linha.valor) ?? "", trecho: trechoLegivel(linha.trecho_origem), motivo });
    const historico = [
      ...superadas.map(l => { const d = dadosDaLinha(l); return item(l, typeof d?.motivo_superacao === "string" ? `Superada: ${d.motivo_superacao}` : "Superada"); }),
      ...rejeitadas.map(l => item(l, "Rejeitada pela curadoria")),
      ...candidatas.filter(l => l !== corrente).map(l => item(l, "Proposta anterior do mesmo campo")),
    ].sort((a, b) => instante(b.linha.created_at) - instante(a.linha.created_at));
    resultado[campo] = {
      corrente, texto: lido ?? "", trecho: corrente ? trechoLegivel(corrente.trecho_origem) : "", historico,
      aplicavel: Boolean(corrente && lido),
      motivo: !corrente ? (historico.length ? "Sem proposta vigente: só há registros de histórico." : "Sem valor extraído.")
        : lido === null ? "Conteúdo em formato inválido: não pode ser aplicado à ficha." : !lido ? "A proposta veio sem valor." : null,
    };
  }
  return resultado;
}

// ---------------------------------------------------------------- valores

const SP = "America/Sao_Paulo";
const diaSP = (iso: string) => new Date(iso).toLocaleDateString("pt-BR", { timeZone: SP, day: "2-digit", month: "2-digit", year: "numeric" });
/** Data sem hora fica só a data, sem inventar horário nem converter fuso. */
export function dataProposta(v: string | null): { texto: string; dia: string } | null {
  const t = limpo(v);
  const local = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(t);
  if (local) return dataProposta(`${local[3]}-${local[2]}-${local[1]}`);
  const so = /^(\d{4})-(\d{2})-(\d{2})$/.exec(t);
  if (so) return Number.isNaN(Date.parse(`${t}T12:00:00Z`)) ? null : { texto: `${so[3]}/${so[2]}/${so[1]}`, dia: `${so[3]}/${so[2]}/${so[1]}` };
  if (!/^\d{4}-\d{2}-\d{2}T/.test(t) || Number.isNaN(Date.parse(t))) return null;
  return { dia: diaSP(t), texto: new Date(t).toLocaleString("pt-BR", { timeZone: SP, day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }) };
}
export function horaProposta(v: string | null): string | null {
  const m = /^(\d{1,2})\s*(?:h|:)\s*(\d{2})?$/i.exec(limpo(v));
  if (!m) return null;
  const h = Number(m[1]), min = Number(m[2] ?? "0");
  return h > 23 || min > 59 ? null : `${String(h).padStart(2, "0")}:${String(min).padStart(2, "0")}`;
}
interface RodadaIAValor { abertura: string | null; prazo_fim: string | null; resultado_em: string | null }
function rodadasIA(v: string | null): RodadaIAValor[] | null {
  try { const r = JSON.parse(v ?? ""); return Array.isArray(r) && r.length ? r as RodadaIAValor[] : null; } catch { return null; }
}

/** Texto e JSON coexistem no contrato; nunca aplica um objeto inteiro em um campo textual. */
export function dadosDaLinha(l: { valor: string | null }): Record<string, unknown> | null {
  try { const v = JSON.parse(l.valor ?? ""); return v && typeof v === "object" && !Array.isArray(v) ? v : null; } catch { return null; }
}
export function valorDaLinha(l: LinhaFicha): string {
  const d = dadosDaLinha(l);
  return d ? textoLegivel(l.valor) ?? "" : limpo(l.valor);
}
export function evidenciaDaLinha(l: LinhaFicha): string {
  const d = dadosDaLinha(l);
  return typeof d?.evidencia === "string" ? d.evidencia : l.trecho_origem ?? "";
}
export function inconsistenciasSemanticas(l: LinhaFicha, linhas: LinhaFicha[]): string[] {
  if (!["requisitos_ies", "resumo_tldr", "restricao_ies_sugerida"].includes(l.campo)) return [];
  const empresaExecutora = linhas.some(x => {
    const d = dadosDaLinha(x);
    return x.campo === "elegibilidade_participante" && d?.tipo_participante === "empresa" && d.papel === "executora" && d.estado === "permitido";
  });
  const t = l.valor ?? "";
  return empresaExecutora && /deve ser ICT|deve ser uma ICT|não como executora|exclui_privadas_com_fins_lucrativos/i.test(t)
    ? ["Divergência institucional: a matriz propõe empresa privada brasileira como executora, mas este texto/restrição limita a execução a ICT. Confira o item 3.3/3.3.1 e não estenda a definição de ICT às empresas."] : [];
}

/** Conteúdo que já está na ficha para o destino; null quando não há nada. */
export function curadoAtual(destino: Destino, edital: EditalFicha, rodadas: RodadaFicha[]): string | null {
  switch (destino) {
    case "publicado_em": return edital.publicado_em ? diaSP(edital.publicado_em) : null;
    case "prazo_fim": { const r = rodadas.find(r => r.prazo_fim); return r?.prazo_fim ? diaSP(r.prazo_fim) : null; }
    case "resultado_em": { const r = rodadas.find(r => r.resultado_em); return r?.resultado_em ? diaSP(r.resultado_em) : null; }
    case "hora_declarada": return null;
    case "rodadas": return rodadas.length ? `${rodadas.length} rodada(s) registrada(s)` : null;
    default: return limpo(edital[destino]) || null;
  }
}

export const AVISO_ESTRUTURADA = "Proposta estruturada por participante: o texto que a acompanha ainda não foi conferido com os papéis e exige revisão humana antes de ser usado.";
export interface Avaliacao {
  linha: LinhaFicha; def: DefCampo; origem: Origem;
  /** Como o valor aparece na tela. */ exibicao: string;
  /** Valor que iria para a ficha se a sugestão fosse usada. */ valorDestino: string | null;
  selecionavel: boolean; motivo: string | null; avisos: string[];
}

/** Decide se uma proposta pode ser levada à ficha. Conteúdo curado nunca é sobrescrito; sugestão revisada não volta a ser usada. */
export function avaliar(linha: LinhaFicha, edital: EditalFicha, rodadas: RodadaFicha[], vigentes: LinhaFicha[] = []): Avaliacao {
  const def = defCampo(linha.campo), origem = linha.origem ?? "hermes", avisos: string[] = [];
  const base = { linha, def, origem, avisos };
  const lido = valorDaLinha(linha);
  const bruto = def.destino === "abrangencia" ? abrangenciaNormalizada(lido) : lido;
  const dados = dadosDaLinha(linha);
  avisos.push(...inconsistenciasSemanticas(linha, vigentes));
  const nao = (motivo: string, exibicao = bruto || "Sem valor"): Avaliacao => ({ ...base, exibicao, valorDestino: null, selecionavel: false, motivo });
  if (!bruto) return nao("A proposta veio sem valor.");
  if (def.papel !== "proposta" || !def.destino) return nao(def.secao === "outros" ? "Este campo ainda não tem lugar na ficha." : "Informação de apoio: não preenche campo da ficha.");
  const destino = def.destino;
  let exibicao = bruto, valor: string | null = bruto;
  if (destino === "restricao_ies") {
    exibicao = ROTULO_PROPOSTA_RESTRICAO[bruto] ?? bruto;
    if (!(bruto in ROTULO_RESTRICAO)) valor = null;
  } else if (destino === "abrangencia") {
    exibicao = ABRANGENCIA[bruto] ?? bruto;
    if (!(bruto in ABRANGENCIA)) valor = null;
  } else if (destino === "publicado_em" || destino === "prazo_fim" || destino === "resultado_em") {
    const d = dataProposta(bruto);
    exibicao = d?.texto ?? bruto; if (!d) valor = null;
    const atual = d && destino !== "publicado_em" ? rodadas.find(r => r[destino])?.[destino] : null;
    if (d && atual && diaSP(atual) !== d.dia) avisos.push(`Diverge da data registrada na rodada (${diaSP(atual)}). Confira o documento antes de decidir.`);
  } else if (destino === "hora_declarada") {
    const h = horaProposta(bruto);
    exibicao = h ?? bruto; valor = h;
  } else if (destino === "rodadas") {
    const rs = rodadasIA(bruto);
    valor = rs ? bruto : null;
    exibicao = rs ? rs.map((r, i) => `Rodada ${i + 1}: ${[r.abertura && `abertura ${dataProposta(r.abertura)?.texto}`, r.prazo_fim && `prazo ${dataProposta(r.prazo_fim)?.texto}`, r.resultado_em && `resultado ${dataProposta(r.resultado_em)?.texto}`].filter(Boolean).join(", ")}`).join("\n") : bruto;
  }
  if (destino === "abrangencia" && bruto === "nacional" && !/abrang[êe]ncia nacional|todo (?:o )?(?:territ[óo]rio nacional|brasil)|qualquer (?:UF|unidade da federa[çc][ãa]o)|todas as (?:UFs|unidades da federa[çc][ãa]o)/i.test(evidenciaDaLinha(linha)))
    avisos.push("Abrangência nacional sem evidência explícita: o rótulo nacional, sozinho, não comprova participação de qualquer UF.");
  // O coletor passou a juntar um "texto" às propostas de público elegível por participante. Esse texto pode contradizer os próprios papéis: só entra por decisão do curador.
  if (destino === "quem_pode" && Array.isArray(dados?.participantes)) avisos.push(AVISO_ESTRUTURADA);
  if (dados?.por_papel) avisos.push("Restrição específica por papel: confira executora e parceira separadamente; não aplicar como restrição geral da ficha.");
  if (["objetivo", "quem_pode"].includes(destino) && cortado(curadoAtual(destino, edital, rodadas)) && bruto.length <= 120)
    avisos.push("Texto possivelmente incompleto: a ficha original está cortada e esta proposta ainda tem até 120 caracteres. Conferir o texto integral.");
  if (cortado(bruto)) avisos.push("Texto cortado pelo coletor: termina com reticências e não traz o trecho completo.");
  if (def.legado) avisos.push("Formato legado em texto, preservado. A contrapartida estruturada, quando houver, é revisada à parte.");
  const com = (motivo: string): Avaliacao => ({ ...base, exibicao, valorDestino: null, selecionavel: false, motivo });
  const atual = curadoAtual(destino, edital, rodadas);
  const textoLivre = ["resumo_tldr", "objetivo", "quem_pode", "recursos", "requisitos_ies", "contrapartida"].includes(destino);
  if (atual && textoLivre && atual === valor) return com("Igual ao que já está na ficha.");
  if (atual) return com("A ficha já tem conteúdo neste campo, e ele é preservado.");
  if (avisos.some(a => /Divergência institucional|sem evidência explícita|Restrição específica por papel|Texto possivelmente incompleto|Proposta estruturada por participante/.test(a))) return com("Exige revisão humana antes de usar esta sugestão.");
  if (linha.status !== "pendente") return com("Esta proposta já foi revisada pela curadoria.");
  if (valor == null) return com(destino === "restricao_ies" ? "Sem equivalente no campo publicado: a incompatibilidade vai para a matriz de participantes, não para o resumo."
    : destino === "hora_declarada" ? "Horário fora do formato esperado: defina manualmente na curadoria." : "Valor fora do vocabulário ou do formato esperado para este campo.");
  if (destino === "hora_declarada" && rodadas.length > 1) return com("Há mais de uma rodada: a curadoria precisa indicar a qual o horário se refere.");
  return { ...base, exibicao, valorDestino: valor, selecionavel: true, motivo: null };
}

// ---------------------------------------------------------------- usar sugestões selecionadas

export interface EmUso { destino: Destino; rotulo: string; valor: string; exibicao: string; linhaId: string; origem: Origem }
/** Leva as sugestões marcadas para a revisão em tela. Não muda o status da proposta, não grava e não publica. */
export function usarSelecionadas(avaliacoes: Avaliacao[], selecionadas: string[], emUso: EmUso[] = []) {
  const resultado = [...emUso], recusadas: { id: string; motivo: string }[] = [];
  for (const id of selecionadas) {
    const a = avaliacoes.find(a => a.linha.id === id);
    if (!a) { recusadas.push({ id, motivo: "Proposta fora da revisão corrente." }); continue; }
    if (!a.selecionavel || a.valorDestino == null || !a.def.destino) { recusadas.push({ id, motivo: a.motivo ?? "Sugestão não pode ser usada." }); continue; }
    if (resultado.some(e => e.destino === a.def.destino)) { recusadas.push({ id, motivo: "Já há outra sugestão em uso para este campo." }); continue; }
    resultado.push({ destino: a.def.destino, rotulo: a.def.rotulo, valor: a.valorDestino, exibicao: a.exibicao, linhaId: id, origem: a.origem });
  }
  return { emUso: resultado, recusadas };
}

// ---------------------------------------------------------------- lacunas e IA

export interface Lacuna { secao: SecaoId; rotulo: string; campoIA: CampoIA | null; motivo: string }
const IA_TEXTOS: { destino: Destino; campoIA: CampoIA; secao: SecaoId; rotulo: string }[] = [
  { destino: "resumo_tldr", campoIA: "resumo_tldr", secao: "resumo_tldr", rotulo: "Resumo (TL;DR)" },
  { destino: "requisitos_ies", campoIA: "requisitos_ies", secao: "requisitos_ies", rotulo: "Requisitos institucionais" },
  { destino: "restricao_ies", campoIA: "restricao_ies", secao: "restricao_ies", rotulo: "Restrição para IES" },
  { destino: "contrapartida", campoIA: "contrapartida", secao: "contrapartida", rotulo: "Contrapartida" },
  { destino: "abrangencia", campoIA: "abrangencia", secao: "abrangencia", rotulo: "Abrangência" },
  { destino: "objetivo", campoIA: "objetivo", secao: "textos", rotulo: "Objetivo" },
  { destino: "quem_pode", campoIA: "quem_pode", secao: "textos", rotulo: "Quem pode participar" },
  { destino: "recursos", campoIA: "recursos", secao: "textos", rotulo: "Recursos" },
];
/** Lacuna: a ficha está vazia ou cortada e o Hermes não enviou proposta completa. Só nas lacunas a IA complementa por padrão. */
export function lacunasDaFicha(edital: EditalFicha, rodadas: RodadaFicha[], vigentes: LinhaFicha[]): Lacuna[] {
  const lacunas: Lacuna[] = [];
  const doDestino = (d: Destino) => vigentes.filter(l => defCampo(l.campo).destino === d && valorDaLinha(l));
  for (const c of IA_TEXTOS) {
    if (!vazioOuCortado(curadoAtual(c.destino, edital, rodadas))) continue;
    const propostas = doDestino(c.destino);
    if (c.destino === "contrapartida" && vigentes.some(l => l.campo === "contrapartida_estruturada")) continue;
    if (!propostas.length) lacunas.push({ secao: c.secao, rotulo: c.rotulo, campoIA: c.campoIA, motivo: "O Hermes ainda não enviou proposta." });
    else if (propostas.every(l => cortado(valorDaLinha(l)))) lacunas.push({ secao: c.secao, rotulo: c.rotulo, campoIA: c.campoIA, motivo: "A proposta do Hermes está cortada." });
  }
  if (!rodadas.length && !doDestino("prazo_fim").length) lacunas.push({ secao: "cronograma", rotulo: "Cronograma", campoIA: "rodadas", motivo: "Sem rodadas registradas e sem prazo proposto." });
  if (!vigentes.some(l => l.campo === "elegibilidade_participante")) lacunas.push({ secao: "matriz", rotulo: "Matriz de participantes", campoIA: null, motivo: "O Hermes ainda não enviou classificações individuais. A IA não classifica participantes." });
  return lacunas;
}

const CAMPO_DA_IA: Partial<Record<CampoIA, string>> = {
  resumo_tldr: "resumo_tldr", objetivo: "objetivo", quem_pode: "quem_pode", recursos: "recursos", contrapartida: "contrapartida",
  restricao_ies: "restricao_ies_sugerida", requisitos_ies: "requisitos_ies", abrangencia: "abrangencia", rodadas: "rodadas_ia",
};
/** Converte a resposta da IA em sugestões da mesma ficha. `permitidos` restringe às lacunas; valores em reais ficam fora (confirmação individual). */
export function linhasDaIA(editalId: string, sugestoes: SugestoesIA, permitidos: CampoIA[] | null, agora = new Date().toISOString()): LinhaFicha[] {
  return (Object.entries(sugestoes) as [CampoIA, NonNullable<SugestoesIA[CampoIA]>][]).flatMap(([campoIA, s]) => {
    const campo = CAMPO_DA_IA[campoIA];
    if (!campo || (permitidos && !permitidos.includes(campoIA))) return [];
    return [{ id: `ia:${campo}`, edital_id: editalId, campo, valor: typeof s.valor === "string" ? s.valor : JSON.stringify(s.valor), trecho_origem: s.trecho_origem,
      url_origem: null, documento_id: null, pagina: null, confianca: null, status: "pendente", created_at: agora, origem: "ia" as const }];
  });
}

/** Só problemas que precisam de decisão humana; não trata campo curado preservado como erro. */
export function pendenciasDaFicha(edital: EditalFicha, rodadas: RodadaFicha[], linhas: LinhaFicha[]) {
  const { vigentes } = separarVigentes(linhas);
  const itens = lacunasDaFicha(edital, rodadas, vigentes).map(l => `${l.rotulo}: ${l.motivo}`);
  for (const l of vigentes) {
    const a = avaliar(l, edital, rodadas, vigentes);
    itens.push(...a.avisos.filter(t => !t.startsWith("Formato legado")).map(t => `${a.def.rotulo}: ${t}`));
    if (l.campo === "elegibilidade_participante") {
      const r = lerProposta(l as LinhaExtracaoElegibilidade);
      if (!r.ok) itens.push(`Matriz: proposta ${l.id} ilegível.`);
      else itens.push(...bloqueios(r.proposta).map(t => `Matriz (${r.proposta.tipo_participante}/${r.proposta.papel}): ${t}`));
    }
    const d = dadosDaLinha(l);
    if (l.campo === "contrapartida_estruturada") {
      if (d?.motivo_lacuna) itens.push(`Contrapartida: ${d.motivo_lacuna}`);
      if (!Array.isArray(d?.evidencias) || !d.evidencias.length) itens.push("Contrapartida: sem evidência documental da exigência.");
      if (d?.percentual == null || d?.valor_minimo == null) itens.push("Contrapartida: percentual/valor mínimo desconhecidos, não equivalem a zero.");
    }
    if (["resumo_tldr", "requisitos_ies", "elegibilidade_participante", "contrapartida_estruturada", "prazo_submissao"].includes(l.campo) && (l.pagina == null || !d?.item))
      itens.push(`${defCampo(l.campo).rotulo}: referência de seção/item ou página incompleta.`);
  }
  return [...new Set(itens)];
}
