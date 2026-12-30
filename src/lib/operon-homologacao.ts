// Homologação em bloco: confere cada ficha automaticamente e separa as prontas das que precisam de alguém. Regras puras, sem gravação.
import { acompanhamentoConfirmado, transicaoCuradoria } from "@/lib/operon-curadoria-state";
import { cortado } from "@/lib/operon-ficha-propostas";
import { ehVigente, fmtData, rodadaVigente, type EditalRow } from "@/pages/editais/CuradoriaPage";

export type CampoFicha = "resumo_tldr" | "objetivo" | "quem_pode" | "recursos" | "contrapartida" | "requisitos_ies" | "restricao_ies" | "abrangencia" | "valor" | "rodadas" | "areas" | "palavras_chave" | "termos_proximos";
/** O edital pode não tratar dos opcionais: "não consta" basta. Os demais precisam de conteúdo para homologar. */
export const CAMPOS_FICHA: { campo: CampoFicha; rotulo: string; opcional?: boolean }[] = [
  { campo: "resumo_tldr", rotulo: "Resumo" }, { campo: "objetivo", rotulo: "Objetivo" }, { campo: "quem_pode", rotulo: "Público elegível" }, { campo: "rodadas", rotulo: "Prazo" },
  { campo: "areas", rotulo: "Áreas" }, { campo: "palavras_chave", rotulo: "Palavras-chave" }, { campo: "termos_proximos", rotulo: "Termos próximos" }, { campo: "abrangencia", rotulo: "Abrangência" },
  { campo: "restricao_ies", rotulo: "Restrição para IES", opcional: true }, { campo: "requisitos_ies", rotulo: "Requisitos da instituição", opcional: true }, { campo: "recursos", rotulo: "Recursos", opcional: true },
  { campo: "contrapartida", rotulo: "Contrapartida", opcional: true }, { campo: "valor", rotulo: "Valor", opcional: true },
];
export type EstadoIA = "preenchido" | "proposto" | "nao_consta" | "falhou";
export interface Preenchimento { edital_id: string; campo: string; estado: EstadoIA; valor: unknown; trecho: string | null; motivo: string | null }
export type EstadoCampo = "ok" | "proposto" | "nao_consta" | "conferir" | "falta";
export interface ItemFicha { campo: CampoFicha; rotulo: string; estado: EstadoCampo; valor: string; trecho: string | null; motivo: string | null }
export interface Conferencia { edital: EditalRow; itens: ItemFicha[]; prontos: number; pendencias: ItemFicha[]; propostos: ItemFicha[]; pronta: boolean }

const limpo = (v: unknown) => typeof v === "string" ? v.trim() : "";
const texto = (v: unknown) => Array.isArray(v) ? v.filter(x => typeof x === "string").join(", ") : v == null ? "" : String(v).trim();
const semAcento = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/** Prazo escrito no resumo diferente do prazo vigente: foi o erro mais comum nas fichas revisadas em 30/12/2026. */
export function prazoDoResumoDiverge(resumo: string, prazoVigente: string | null | undefined): string | null {
  if (!prazoVigente) return null;
  const citadas = [...resumo.matchAll(/\bat[eé]\s+(?:o dia\s+|às?\s+\S+\s+(?:de\s+)?)?(\d{2}\/\d{2}\/\d{4})/gi)].map(m => m[1]);
  const vigente = fmtData(prazoVigente);
  // Outras datas, como a do cadastro prévio, são legítimas quando o prazo vigente também está escrito.
  return citadas.length && !resumo.includes(vigente) ? `O resumo diz "até ${citadas[0]}", mas o prazo vigente é ${vigente}.` : null;
}
/** Restrição que contradiz o texto de quem pode participar. */
export function restricaoDiverge(restricao: string | null | undefined, publico: string): string | null {
  const t = semAcento(publico);
  const soSemFins = /privadas?,? sem fins (lucrativos|de lucro)/.test(t) && !/com fins (lucrativos|de lucro)|com ou sem fins/.test(t);
  if (soSemFins && (restricao === "sem_restricao" || restricao === "nao_informado")) return "O texto cita instituição privada sem fins lucrativos, mas a ficha não registra a restrição.";
  return null;
}

export function conferirFicha(edital: EditalRow, linhas: Preenchimento[]): Conferencia {
  const ia = new Map(linhas.map(l => [l.campo, l]));
  const vig = rodadaVigente(edital.oe_rodada);
  const itens = CAMPOS_FICHA.map(({ campo, rotulo, opcional }): ItemFicha => {
    const l = ia.get(campo === "valor" ? "valor_total_reais" : campo) ?? (campo === "valor" ? ia.get("valor_tipo") : undefined);
    const ficha = edital as unknown as Record<string, unknown>;
    const atual = campo === "rodadas" ? (vig?.prazo_fim ? `até ${fmtData(vig.prazo_fim)}` : vig?.abertura ? `abre em ${fmtData(vig.abertura)}` : "")
      : campo === "valor" ? texto(edital.valor_total_reais ?? (edital.valor_tipo ? "Sem total da chamada" : "")) : texto(ficha[campo]);
    const base = { campo, rotulo, trecho: l?.trecho ?? null };
    if (!atual) {
      if (l?.estado === "proposto") return { ...base, estado: "proposto", valor: campo === "rodadas" ? prazoProposto(l.valor) : texto(l.valor), motivo: null };
      if (l?.estado === "nao_consta" && opcional) return { ...base, estado: "nao_consta", valor: "", motivo: "O edital não informa." };
      return { ...base, estado: "falta", valor: "", motivo: l?.motivo ?? "Ainda não preenchido." };
    }
    const motivo = typeof ficha[campo] === "string" && cortado(atual) ? "O texto está cortado."
      : campo === "resumo_tldr" ? prazoDoResumoDiverge(atual, vig?.prazo_fim)
      : campo === "restricao_ies" ? restricaoDiverge(atual, `${edital.quem_pode ?? ""} ${edital.requisitos_ies ?? ""}`) : null;
    return { ...base, estado: motivo ? "conferir" : "ok", valor: atual, motivo };
  });
  const pendencias = itens.filter(i => i.estado === "falta" || i.estado === "conferir"), propostos = itens.filter(i => i.estado === "proposto");
  return { edital, itens, prontos: itens.length - pendencias.length, pendencias, propostos, pronta: pendencias.length === 0 };
}
const prazoProposto = (v: unknown) => {
  const fim = Array.isArray(v) ? (v as { prazo_fim?: string | null }[]).map(r => r?.prazo_fim).filter((p): p is string => !!p).sort().pop() : null;
  return fim ? `até ${fmtData(fim)}` : "Datas propostas";
};

export interface FilaHomologacao { novas: Conferencia[]; noAr: Conferencia[]; prontas: Conferencia[]; pendentes: Conferencia[]; aPreencher: Conferencia[] }
/** Novas (ainda não publicadas) e publicadas vigentes com lacuna ou proposta. Encerradas e em acompanhamento ficam fora. */
export function filaHomologacao(editais: EditalRow[], linhas: Preenchimento[], agora = Date.now()): FilaHomologacao {
  const por = new Map<string, Preenchimento[]>();
  for (const l of linhas) por.set(l.edital_id, [...(por.get(l.edital_id) ?? []), l]);
  const temPrazo = (e: EditalRow) => (e.oe_rodada ?? []).some(r => r.abertura || r.prazo_fim);
  const lista = editais.filter(e => !acompanhamentoConfirmado(e) && e.status_curadoria !== "descartado" && (ehVigente(e, agora) || (!temPrazo(e) && !e.situacao)))
    .map(e => conferirFicha(e, por.get(e.id) ?? []));
  const novas = lista.filter(c => c.edital.status_curadoria !== "publicado");
  const noAr = lista.filter(c => c.edital.status_curadoria === "publicado" && (c.pendencias.length > 0 || c.propostos.length > 0));
  const todas = [...novas, ...noAr];
  return {
    novas, noAr, prontas: todas.filter(c => c.pronta), pendentes: todas.filter(c => !c.pronta),
    aPreencher: todas.filter(c => c.pendencias.some(p => p.estado === "falta" || (p.motivo === "O texto está cortado." && c.edital.status_curadoria !== "publicado"))),
  };
}

/** O que a homologação grava: propostas da IA só em campo ainda vazio e, em ficha nova, a publicação. Nada do que a curadoria escreveu muda. */
export function gravacaoHomologacao(c: Conferencia, linhas: Preenchimento[], agora: string, userId?: string) {
  if (!c.pronta) throw new Error("Esta ficha ainda tem pendência e não pode ser homologada em bloco.");
  const e = c.edital, ficha = e as unknown as Record<string, unknown>, campos: Record<string, unknown> = {};
  const vazio = (v: unknown) => v == null || limpo(v) === "" && typeof v === "string" || Array.isArray(v) && v.length === 0;
  const propostas = linhas.filter(l => l.edital_id === e.id && l.estado === "proposto" && l.valor != null);
  for (const l of propostas) if (l.campo !== "rodadas" && !l.campo.startsWith("valor_") && vazio(ficha[l.campo])) campos[l.campo] = l.valor;
  const de = (campo: string) => propostas.find(l => l.campo === campo)?.valor;
  if (vazio(e.valor_total_reais) && de("valor_total_reais") && (de("valor_tipo") || e.valor_tipo)) { campos.valor_total_reais = de("valor_total_reais"); campos.valor_tipo = de("valor_tipo") ?? e.valor_tipo; }
  if (campos.resumo_tldr) campos.resumo_tldr_atualizado_em = agora;
  const temRodada = (e.oe_rodada ?? []).some(r => r.abertura || r.prazo_fim);
  const rodadas = temRodada || !Array.isArray(de("rodadas")) ? [] : (de("rodadas") as Record<string, unknown>[]).map((r, i) => ({ ...r, edital_id: e.id, ordem: i + 1 }));
  return { edital: { ...campos, ...(e.status_curadoria === "publicado" ? {} : transicaoCuradoria("publicar", agora, userId)) }, rodadas, campos: propostas.map(l => l.campo) };
}
