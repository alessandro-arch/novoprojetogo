/** Declarative, read-only presentation. No persistence or default subsidy/deadline inference. */
export type EvidenceRef = { label: string; page?: number; section?: string };
export type AdaptiveField =
  | { key: string; label: string; state: "supported"; text: string; evidence: readonly EvidenceRef[] }
  | { key: string; label: string; state: "pending" | "unknown"; reason?: string }
  | { key: string; label: string; state: "not_applicable" };
export type PublicDirective = { title: string; url: string; version?: string };
export type AdaptiveSummary = {
  title: string;
  fields: readonly AdaptiveField[];
  directive?: PublicDirective;
  editorialNote?: string;
};
export type VisibleField = { key: string; label: string; text: string; state: "supported" | "pending" | "unknown"; evidence: readonly EvidenceRef[] };
export function visibleFields(fields: readonly AdaptiveField[]): VisibleField[] {
  if (!Array.isArray(fields)) throw new Error("Campos de apresentação inválidos.");
  const keys = new Set<string>();
  const result: VisibleField[] = [];
  for (const field of fields) {
    if (!field || !["supported", "pending", "unknown", "not_applicable"].includes(field.state)) throw new Error("Estado de apresentação inválido.");
    if (!field.key.trim() || !field.label.trim() || keys.has(field.key)) throw new Error("Campo de apresentação inválido.");
    keys.add(field.key);
    if (field.state === "not_applicable") continue;
    if (field.state === "supported") {
      if (!field.text.trim() || !field.evidence.length || field.evidence.some((ref) => !ref.label.trim() || (ref.section !== undefined && typeof ref.section !== "string") || (ref.page !== undefined && (!Number.isInteger(ref.page) || ref.page < 1)))) {
        throw new Error("Afirmação sem referência documental válida.");
      }
      result.push({ key: field.key, label: field.label, text: field.text, state: field.state, evidence: field.evidence });
    } else {
      const base = field.state === "pending" ? "Pendente de verificação." : "Não informado.";
      result.push({ key: field.key, label: field.label, text: field.reason?.trim() ? base + " " + field.reason.trim() : base, state: field.state, evidence: [] });
    }
  }
  return result;
}
/** Caller must supply an independently verified, public official URL. Browsing occurs only on user click. */
export function publicDirectiveUrl(directive: PublicDirective): string {
  if (!directive.title.trim()) throw new Error("Referência oficial sem título.");
  const u = new URL(directive.url);
  if (u.protocol !== "https:" || u.username || u.password || !u.hostname.includes(".") || u.hostname.endsWith(".local") || /^\d+\.\d+\.\d+\.\d+$/.test(u.hostname)) throw new Error("Referência oficial pública inválida.");
  return u.href;
}
