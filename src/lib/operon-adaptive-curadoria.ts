import type { EditalRow } from "../pages/editais/CuradoriaPage";
import type { AdaptiveField, AdaptiveSummary } from "./operon-adaptive-summary";

/** Local UI opt-in only; not an authorization or backend-isolation mechanism. */
export function adaptiveReviewEnabled(dev: boolean, flag: unknown, hostname: string): boolean {
  return dev === true && flag === "true" && ["localhost", "127.0.0.1", "[::1]"].includes(hostname);
}

function recorded(key: string, label: string, value: unknown): AdaptiveField {
  if (typeof value !== "string" || !value.trim() || value.trim() === "__none__") return { key, label, state: "unknown" };
  const text = value.trim();
  if (/^(\{|\[)/.test(text) || /(\.\.\.|…)$/.test(text)) return { key, label, state: "pending", reason: "Registro incompleto ou com formato não legível; consulte o campo original." };
  return { key, label, state: "pending", reason: `Registro atual (não validado nesta ficha): ${text}` };
}
function recordedRounds(rodadas: EditalRow["oe_rodada"]): AdaptiveField {
  const rows = Array.isArray(rodadas) ? rodadas : [];
  const values = rows.map(r => {
    if (!r || !Number.isInteger(r.ordem) || r.ordem < 1) return null;
    const deadline = typeof r.prazo_fim === "string" && /^\d{4}-\d{2}-\d{2}T/.test(r.prazo_fim) && /(?:Z|[+-]\d{2}:\d{2})$/.test(r.prazo_fim) && Number.isFinite(Date.parse(r.prazo_fim)) ? r.prazo_fim : null;
    return `Rodada ${r.ordem}: ${deadline ?? "marco não informado"}`;
  });
  if (!values.length || values.some(v => v === null)) return { key: "rodadas", label: "Prazo / fases", state: "unknown" };
  return {key: "rodadas", label: "Prazo / fases", state: "pending", reason: `Marcos registrados, sem confirmação de fase ou horário oficial: ${values.join("; ")}.`};
}

/** Pure projection of already loaded parent data. No proposal, inferred evidence, link, or write. */
export function adaptiveCuradoriaSummary(edital: Readonly<EditalRow>): { primary: AdaptiveSummary; extra: AdaptiveSummary } {
  return {
    primary: { title: "Ficha adaptativa — consulta", editorialNote: "Somente leitura dos dados já registrados. Não comprova fonte, não aprova nem altera o fluxo de revisão/publicação.", fields: [
      recorded("objetivo", "Finalidade", edital.objetivo),
      recorded("quem_pode", "Elegibilidade", edital.quem_pode),
      recorded("recursos", "Apoio", edital.recursos),
      recorded("requisitos_ies", "Requisitos institucionais", edital.requisitos_ies),
      recordedRounds(edital.oe_rodada),
    ]},
    extra: { title: "Informações complementares registradas", fields: [
      recorded("resumo_tldr", "Resumo", edital.resumo_tldr),
      recorded("contrapartida", "Contrapartida", edital.contrapartida),
      recorded("restricao_ies", "Restrição para IES", edital.restricao_ies),
      recorded("abrangencia", "Abrangência", edital.abrangencia),
      recorded("areas", "Áreas", Array.isArray(edital.areas) && edital.areas.every(a => typeof a === "string") ? edital.areas.filter(a => a.trim()).join(", ") : null),
    ]},
  };
}
