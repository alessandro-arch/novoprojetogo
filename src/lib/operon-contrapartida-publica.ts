export const CONSULTAR_CONTRAPARTIDA = "Consulte as exigências de contrapartida no edital oficial";

type FichaPublica = { contrapartida?: string | null; verificado_em?: string | null; verificado_por?: string | null };
const normalizar = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const incompleto = (s: string) => /\.\.\.|…|nao confirmad|nao informad|pendente|a confirmar|nao localizad|desconhecid|incomplet/i.test(normalizar(s));
const legivel = (v: unknown): string | null => typeof v === "string" && !!v.trim() && !/[{}\[\]]/.test(v) && !incompleto(v) ? v.trim() : null;
const modalidade = (s: string) => {
  const n = normalizar(s);
  if (/nao financeira|economica/.test(n) && /financeira/.test(n.replace(/nao financeira/g, ""))) return "Financeira e não financeira";
  if (/nao financeira|economica/.test(n)) return "Não financeira";
  return /financeira/.test(n) ? "Financeira" : null;
};
const dispensaExplicita = (s: string) => /^(?:(?:a )?contrapartida (?:nao (?:e |sera )?exigida|dispensada)|nao (?:e |sera )?exigida contrapartida|nao ha exigencia de contrapartida|sem exigencia de contrapartida)[.!]?$/i.test(normalizar(s.trim()));

/** Somente o conteúdo da ficha curada. Não consulta propostas nem confunde publicação com revisão. */
export function contrapartidaPublica(e: FichaPublica): string {
  const raw = e.contrapartida?.trim();
  if (!raw || !e.verificado_por || !e.verificado_em || !Number.isFinite(Date.parse(e.verificado_em))) return CONSULTAR_CONTRAPARTIDA;
  if (/^[{\[]/.test(raw)) {
    let d: Record<string, unknown>;
    try { d = JSON.parse(raw); } catch { return CONSULTAR_CONTRAPARTIDA; }
    if (!d || Array.isArray(d) || d.superado === true || d.formato !== "estruturado_v1"
      || d.status === "pendente" || d.status === "descartado" || d.motivo_lacuna || d.motivo_lacuna_limites || d.pendencia) return CONSULTAR_CONTRAPARTIDA;
    // Exigência declarada não substitui evidência explícita de dispensa.
    if (d.exigencia === "dispensada") {
      const evidencias = Array.isArray(d.evidencias) ? d.evidencias : [];
      return evidencias.some(v => v && typeof v.trecho === "string" && dispensaExplicita(v.trecho)) ? "Contrapartida não exigida" : CONSULTAR_CONTRAPARTIDA;
    }
    const m = typeof d.modalidade === "string" ? modalidade(d.modalidade.replace(/_/g, " ")) : null;
    if (d.exigencia !== "obrigatoria" || !m) return CONSULTAR_CONTRAPARTIDA;
    const condicoes: string[] = [];
    for (const key of ["condicoes_aplicaveis", "condicoes", "excecoes", "participantes_aplicaveis"]) {
      const v = d[key];
      if (v == null) continue;
      const vs = Array.isArray(v) ? v : [v];
      for (const value of vs) {
        const texto = legivel(value);
        if (!texto) return CONSULTAR_CONTRAPARTIDA;
        condicoes.push(texto);
      }
    }
    if (d.percentual != null) {
      if (typeof d.percentual !== "number" || !Number.isFinite(d.percentual) || d.percentual < 0) return CONSULTAR_CONTRAPARTIDA;
      const base = legivel(d.base_de_calculo);
      if (!base) return CONSULTAR_CONTRAPARTIDA;
      condicoes.push(`${d.percentual.toLocaleString("pt-BR")}% sobre ${base}`);
    }
    if (d.valor_minimo != null) {
      if (typeof d.valor_minimo !== "number" || !Number.isFinite(d.valor_minimo) || d.valor_minimo < 0) return CONSULTAR_CONTRAPARTIDA;
      condicoes.push(`Mínimo de ${d.valor_minimo.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}`);
    }
    // Tabelas/regras complexas não são achatadas ou descartadas silenciosamente.
    if (["faixas_de_faturamento", "limites", "regras"].some(k => Array.isArray(d[k]) ? (d[k] as unknown[]).length > 0 : !!d[k])) return CONSULTAR_CONTRAPARTIDA;
    if (d.responsavel_pelo_aporte != null) {
      const responsavel = legivel(d.responsavel_pelo_aporte);
      if (!responsavel) return CONSULTAR_CONTRAPARTIDA;
      condicoes.push(`Aporte: ${responsavel}`);
    }
    return [m, ...condicoes].join(" · ");
  }
  const texto = legivel(raw);
  if (!texto) return CONSULTAR_CONTRAPARTIDA;
  if (dispensaExplicita(texto)) return "Contrapartida não exigida";
  const m = modalidade(texto);
  if (!m || !/\b(obrigatoria|exigida)\b/.test(normalizar(texto)) || /\b(se|caso|dispens\w*|facultativ\w*|pode ser|nao exigida)\b/.test(normalizar(texto))) return CONSULTAR_CONTRAPARTIDA;
  const condicoes = texto.replace(/^(?:a\s+)?contrapartida\s+/i, "").replace(/\b(obrigatória|exigida)\b/gi, "").replace(/\s+/g, " ").trim();
  return condicoes.charAt(0).toUpperCase() + condicoes.slice(1);
}