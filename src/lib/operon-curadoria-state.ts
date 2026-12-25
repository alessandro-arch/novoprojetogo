import type { EditalRow } from "@/pages/editais/CuradoriaPage";

// Decisão explícita de Alessandro em 25/12/2026, não uma inferência do título ou das datas.
// IDs exatos preservam a decisão após reload sem mudar o contrato dos coletores ou os rascunhos.
const CONFAP_ACOMPANHAMENTO = new Set([
  "87bb90be-ec43-40f4-a85a-0a94d74d9fdd", // 112 — RAMP
  "2cf1325d-bcf9-4c1e-8576-92e1dbac41c1", // 116 — Water4All
  "65d4a4be-dbd2-4158-a525-a2eb859d0f52", // 117 — Biodiversa+
  "7f43134c-39f7-4fa5-ad76-7fbb8d10ed6b", // 118 — Economia Azul
  "958c5471-5e3b-4d89-baf0-955efd745db4", // 119 — FOREST
]);
export const acompanhamentoConfirmado = (e: Pick<EditalRow, "id" | "oe_fonte" | "status_curadoria">) =>
  e.oe_fonte?.slug === "confap" && e.status_curadoria !== "descartado" && CONFAP_ACOMPANHAMENTO.has(e.id);

export function validarAcaoAcompanhamento(e: EditalRow, acao: AcaoCuradoria) {
  if (acompanhamentoConfirmado(e) && ["publicar", "salvar_publicado", "descartar"].includes(acao))
    throw new Error("Este CONFAP está no acompanhamento por decisão confirmada: não será publicado nem arquivado.");
}

export type AcaoCuradoria = "publicar" | "revisao" | "descartar" | "despublicar" | "salvar_publicado";

export function transicaoCuradoria(acao: AcaoCuradoria, agora: string, userId?: string): Partial<EditalRow> {
  if (acao === "despublicar" || acao === "revisao") return { status_curadoria: "em_revisao" };
  if (acao === "descartar") return { status_curadoria: "descartado" };
  if (acao === "salvar_publicado") return { status_curadoria: "publicado" };
  return { status_curadoria: "publicado", verificado_em: agora, verificado_por: userId };
}

export function atualizarEditalNaLista(lista: EditalRow[] | undefined, id: string, patch: Partial<EditalRow>) {
  return lista?.map((edital) => edital.id === id ? { ...edital, ...patch } : edital);
}