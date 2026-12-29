import { afterEach, describe, expect, it } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import AdaptiveEditalSummary from "./AdaptiveEditalSummary";
import { type AdaptiveSummary, publicDirectiveUrl, visibleFields } from "../../lib/operon-adaptive-summary";

const summary: AdaptiveSummary = {
  title: "Chamada sintética de bolsas",
  editorialNote: "Síntese editorial, não reprodução formal.",
  fields: [
    { key: "modality", label: "Modalidade", state: "supported", text: "Bolsa de mestrado", evidence: [{ label: "Edital sintético", page: 1, section: "Objeto" }] },
    { key: "amount", label: "Valor", state: "unknown" },
    { key: "deadline", label: "Prazo", state: "pending", reason: "Aguardar cronograma." },
    { key: "matching", label: "Contrapartida", state: "not_applicable" },
  ],
  directive: { title: "Diretriz fictícia", url: "https://example.org/notice.pdf", version: "v2" },
};
describe("adaptive summary documentary presentation", () => {
  it("uses arbitrary fields, omits only not-applicable, never equates unknown to zero", () => {
    expect(visibleFields(summary.fields).map((f) => [f.key, f.text])).toEqual([["modality", "Bolsa de mestrado"], ["amount", "Não informado."], ["deadline", "Pendente de verificação. Aguardar cronograma."]]);
  });
  it("requires evidence and unique keys", () => {
    expect(() => visibleFields([{ key: "a", label: "Valor", state: "supported", text: "R$ 1", evidence: [] }])).toThrow();
    expect(() => visibleFields([{ key: "a", label: "A", state: "pending" }, { key: "a", label: "B", state: "unknown" }])).toThrow();
  });
  it("rejects malformed runtime field state", () => {
    expect(() => visibleFields([{ key: "bad", label: "Valor", state: "unexpected" }] as unknown as AdaptiveSummary["fields"])).toThrow();
  });
  it("rejects non-HTTPS or credential-bearing source", () => {
    for (const url of ["javascript:alert(1)", "http://example.org", "https://name:pass@example.org", "https://127.0.0.1"]) expect(() => publicDirectiveUrl({ title: "Fonte", url })).toThrow();
  });
  let root: Root | undefined;
  let host: HTMLDivElement | undefined;
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  afterEach(async () => { if (root) await act(async () => root?.unmount()); host?.remove(); root = undefined; host = undefined; });
  async function render(value: AdaptiveSummary) {
    host = document.createElement("div"); document.body.appendChild(host); root = createRoot(host);
    await act(async () => root?.render(<AdaptiveEditalSummary summary={value} />));
    return host;
  }
  it("renders essential lines, one official link, collapsed audit and no write controls", async () => {
    const el = await render(summary);
    expect(Array.from(el.querySelectorAll('[aria-label="Campos essenciais"] p')).map((p) => p.textContent)).toEqual(["Modalidade: Bolsa de mestrado", "Valor: Não informado.", "Prazo: Pendente de verificação. Aguardar cronograma."]);
    expect(el.querySelectorAll("a")).toHaveLength(1);
    expect(el.querySelector("a")?.getAttribute("href")).toBe(summary.directive?.url);
    expect(el.querySelector("details")?.hasAttribute("open")).toBe(false);
    expect(el.querySelectorAll("button,form,input,textarea")).toHaveLength(0);
  });
  it("fails closed without partial display when evidence is invalid", async () => {
    const el = await render({ ...summary, fields: [{ key: "x", label: "Valor", state: "supported", text: "R$ 1", evidence: [] }] });
    expect(el.querySelector('[role="status"]')?.textContent).toContain("indisponível");
    expect(el.querySelectorAll("a,button,form")).toHaveLength(0);
  });
});
