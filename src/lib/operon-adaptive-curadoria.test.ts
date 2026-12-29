import { describe, expect, it } from "vitest";
import type { EditalRow } from "../pages/editais/CuradoriaPage";
import { adaptiveCuradoriaSummary, adaptiveReviewEnabled } from "./operon-adaptive-curadoria";
const record = (props: Partial<EditalRow> = {}) => ({ titulo: "Ficha fictícia", status_curadoria: "rascunho", ...props } as EditalRow);
describe("Projeção adaptativa conservadora", () => {
  it("exige desenvolvimento, opt-in explícito e host local", () => {
    expect(adaptiveReviewEnabled(true, "true", "localhost")).toBe(true);
    expect(adaptiveReviewEnabled(false, "true", "localhost")).toBe(false);
    expect(adaptiveReviewEnabled(true, true, "localhost")).toBe(false);
    expect(adaptiveReviewEnabled(true, "true", "preview.example.org")).toBe(false);
  });
  it("não transforma nulos e listas vazias em N/A, zero ou cobertura", () => {
    const s = adaptiveCuradoriaSummary(record({ areas: [], contrapartida: null }));
    expect([...s.primary.fields, ...s.extra.fields].every(f => f.state === "unknown")).toBe(true);
  });
  it("preserva textos e separa requisitos, sem elevar status publicado a evidência", () => {
    const s = adaptiveCuradoriaSummary(record({ objetivo: "Finalidade fictícia", recursos: "R$ 0,00", quem_pode: "Pesquisador", requisitos_ies: "Vínculo", status_curadoria: "publicado", url_oficial: "https://example.org/edital" }));
    expect(s.primary.fields.slice(0, 4).every(f => f.state === "pending")).toBe(true);
    expect(s.primary.fields[1]).toMatchObject({ reason: expect.stringContaining("Pesquisador") });
    expect(s.primary.fields[3]).toMatchObject({ reason: expect.stringContaining("Vínculo") });
    expect(s.primary.directive).toBeUndefined();
  });
  it("conteúdo cortado e JSON não viram resumo factual", () => {
    const s = adaptiveCuradoriaSummary(record({ objetivo: "Trecho...", quem_pode: '{"ficticio":true}' }));
    expect(s.primary.fields[0]).toMatchObject({ state: "pending", reason: expect.stringContaining("incompleto") });
    expect(JSON.stringify(s)).not.toContain("Trecho..."); expect(JSON.stringify(s)).not.toContain("ficticio");
  });
  it("mantém rodadas separadas e não presume horário ou fase", () => {
    const s = adaptiveCuradoriaSummary(record({oe_rodada: [{ordem: 1, abertura: null, prazo_fim: null}, {ordem: 2, abertura: null, prazo_fim: "2030-01-02T20:00:00Z"}]}));
    expect(s.primary.fields[4]).toMatchObject({state: "pending", reason: expect.stringContaining("Rodada 1: marco não informado; Rodada 2: 2030-01-02T20:00:00Z")});
    expect(s.primary.fields[4]).toMatchObject({reason: expect.stringContaining("sem confirmação de fase ou horário oficial")});
  });
});
