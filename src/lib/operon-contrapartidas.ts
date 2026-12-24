import { documentoDaLinha, urlSegura, type DocRef, type LinhaExtracaoElegibilidade } from "./operon-propostas-elegibilidade";

export const CAMPO_CONTRAPARTIDA = "contrapartida_estruturada";
export type DadosContrapartida = Record<string, unknown>;
export interface PropostaContrapartida { linha: LinhaExtracaoElegibilidade; dados: DadosContrapartida }
export const objeto = (v: unknown): DadosContrapartida | null => v && typeof v === "object" && !Array.isArray(v) ? v as DadosContrapartida : null;
export function separarContrapartidas(linhas: LinhaExtracaoElegibilidade[]) {
  const vigentes: PropostaContrapartida[] = [], historico: PropostaContrapartida[] = [], erros: string[] = [];
  for (const linha of linhas) {
    if (linha.campo !== CAMPO_CONTRAPARTIDA || linha.status !== "pendente") continue;
    let dados: DadosContrapartida | null;
    try { dados = objeto(JSON.parse(linha.valor ?? "")); } catch { dados = null; }
    if (!dados) { erros.push(`Proposta ${linha.id}: JSON inválido.`); continue; }
    if (dados.superado === true) historico.push({ linha, dados });
    else if (dados.formato === "estruturado_v1") vigentes.push({ linha, dados });
    else erros.push(`Proposta ${linha.id}: formato estruturado não reconhecido.`);
  }
  return { vigentes, historico, erros };
}
/** Nulo não significa zero nem dispensa. Objetos/linhas de tabelas mantêm seus campos. */
export function textoEstruturado(v: unknown): string {
  if (v == null || v === "") return "Não confirmado";
  if (Array.isArray(v)) return v.length ? v.map(textoEstruturado).join("; ") : "Nenhuma informação registrada";
  if (typeof v === "object") return Object.entries(v).map(([k, t]) => `${k.replace(/_/g, " ")}: ${textoEstruturado(t)}`).join("; ");
  return String(v);
}
export function evidenciasDaContrapartida(v: unknown): DadosContrapartida[] {
  return (Array.isArray(v) ? v : v == null ? [] : [v]).map(objeto).filter((v): v is DadosContrapartida => !!v);
}
export function documentoDaEvidencia(p: PropostaContrapartida, e: DadosContrapartida): DocRef | null {
  return documentoDaLinha(p.linha, e.documento_id ?? p.dados.documento_id ?? p.linha.documento_id);
}
/** Um link no JSON não comprova que existe documento vinculado a este edital. */
export const linkDaEvidencia = (e: DadosContrapartida) => urlSegura(e.documento_url ?? e.url);
export const limitesPendentes = (p: PropostaContrapartida) => evidenciasDaContrapartida(p.dados.limites_evidencia).length === 0 || !!p.dados.motivo_lacuna_limites;
export interface DecisaoContrapartida { status: "aprovado" | "editado" | "descartado"; dados: DadosContrapartida | null; curador: string }
/** Independente da elegibilidade; confirma a revisão, não completa números ou evidências desconhecidos. */
export function decidirContrapartida(p: PropostaContrapartida, acao: "aprovar" | "corrigir" | "rejeitar", curador: string, conferido: boolean, correcao?: DadosContrapartida): DecisaoContrapartida {
  if (!curador.trim()) throw new Error("É preciso identificar o curador.");
  if (p.dados.superado === true || p.linha.status !== "pendente") throw new Error("Só propostas vigentes e pendentes podem ser revisadas.");
  if (acao === "rejeitar") return { status: "descartado", dados: null, curador };
  if (!conferido) throw new Error("Confira os documentos e as pendências antes de aprovar.");
  if (acao === "corrigir" && !correcao) throw new Error("Informe a correção.");
  const dados = acao === "corrigir" ? { ...p.dados, ...correcao } : p.dados;
  if (!["obrigatoria", "dispensada", "facultativa", "nao_confirmada"].includes(String(dados.exigencia))) throw new Error("Exigência fora do formato esperado.");
  for (const key of ["percentual", "valor_minimo"]) if (dados[key] != null && (typeof dados[key] !== "number" || !Number.isFinite(dados[key] as number) || (dados[key] as number) < 0)) throw new Error("Valores devem ser números não negativos ou permanecer desconhecidos.");
  if (!evidenciasDaContrapartida(dados.evidencias).some(e => typeof e.trecho === "string" && !!e.trecho.trim() && documentoDaEvidencia(p, e))) throw new Error("Falta evidência com documento real vinculado ao edital.");
  return { status: acao === "corrigir" ? "editado" : "aprovado", dados, curador };
}
