import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import ChamadasPage from "@/pages/editais/ChamadasPage";
import FontesPage from "@/pages/editais/FontesPage";
import type { EditalPublicado } from "@/lib/operon-portal";

const dados = vi.hoisted(() => ({ rows: [] as EditalPublicado[], fonte: { id: "f1", slug: "fapes", nome: "FAPES", esfera: "estadual", uf: "ES" } }));
vi.mock("@/components/operon/usePortalOperon", () => ({
  usePortalOperon: () => ({ user: { id: "usuario-teste" }, lista: { data: dados.rows }, fontes: { data: [dados.fonte] }, seguidos: { data: [] }, seguidosIds: new Set() })
}));
vi.mock("@/components/operon/SeguirEditalButton", () => ({ default: () => null, SeguirEditalCompacto: () => null }));
const base = { id: "base", fonte_id: "f1", numero: "01", ano: 2026, titulo: "", categoria: "Pesquisa", situacao: "aberto", status_curadoria: "publicado", url_oficial: null, visto_ultima_vez_em: null, objetivo: null, recursos: null, quem_pode: null, requisitos_ies: null, restricao_ies: null, contrapartida: null, areas: [], verificado_em: null, tipo: null, oe_fonte: dados.fonte, abrangencia: "nacional" } as EditalPublicado;
const ramp = { ...base, id: "82fcc872-d1a9-44dd-90d9-7d0e28f3cd83", titulo: "RAMP", situacao: "em_julgamento", oe_rodada: [{ ordem: 1, abertura: "2026-06-22T22:00:00Z", prazo_fim: "2026-09-22T13:00:00Z" }, { ordem: 2, abertura: null, prazo_fim: "2027-02-15T14:00:00Z" }] };
const tcc = { ...base, id: "tcc", titulo: "TCC", oe_rodada: [{ ordem: 3, abertura: "2027-02-02T03:00:00Z", prazo_fim: "2027-03-30T20:59:00Z" }] };
const aberta = { ...base, id: "aberta", titulo: "Chamada aberta", oe_rodada: [{ ordem: 1, abertura: null, prazo_fim: "2027-02-13T02:59:00Z", observacao: "hora de encerramento NAO declarada na fonte" }] };
const rascunho = { ...base, id: "nao-publicado", titulo: "Rascunho sigiloso", status_curadoria: "rascunho" };
let root: Root;
const open = async (aba: string, fontes = false) => {
  vi.spyOn(Date, "now").mockReturnValue(Date.parse("2026-12-25T18:00:00Z"));
  dados.rows = [ramp,tcc,aberta,rascunho];
  const el = document.createElement("div"); document.body.append(el); root = createRoot(el);
  await act(async () => { root.render(<MemoryRouter initialEntries={[`/editais/chamadas?aba=${aba}`]}>{fontes ? <FontesPage/> : <ChamadasPage/>}</MemoryRouter>); });
};
afterEach(async () => { if (root) await act(async () => root.unmount()); document.body.innerHTML = ""; window.localStorage.clear(); vi.restoreAllMocks(); });
const tabela = () => document.querySelector("tbody")?.textContent ?? "";
const cartoes = () => document.querySelector(".md\\:hidden.space-y-3")?.textContent ?? "";
describe("Portal: conteúdo desktop e mobile", () => {
  it("Abertos mostra somente inscrição aberta e hora desconhecida explícita", async () => {
    await open("abertos");
    for (const texto of [tabela(), cartoes()]) {
      expect(texto).toContain("Chamada aberta");
      expect(texto).toContain("12/02/2027 · horário a confirmar");
      expect(texto).not.toContain("23:59");
      expect(texto).not.toContain("RAMP");
      expect(texto).not.toContain("TCC");
      expect(texto).not.toContain("Rascunho sigiloso");
    }
  });
  it("Anunciados possui badge e abertura iguais na tabela e nos cartões", async () => {
    await open("anunciados");
    for (const texto of [tabela(), cartoes()]) {
      expect(texto).toContain("TCC");
      expect(texto).toContain("Anunciado");
      expect(texto).toContain("Inscrições abrem em 02/02/2027");
      expect(texto).not.toContain("RAMP");
    }
  });
  it("RAMP aparece em acompanhamento, sem selo aberto e sem chamada nova", async () => {
    await open("em_julgamento");
    for (const texto of [tabela(), cartoes()]) {
      expect(texto).toContain("RAMP");
      expect(texto).toContain("Em julgamento");
      expect(texto).toContain("Inscrições encerradas, acompanhe o resultado");
      expect(texto).not.toContain("TCC");
      expect(texto).not.toContain("Rascunho sigiloso");
    }
  });
  it("lista por fonte também conta apenas inscrição efetivamente aberta", async () => {
    await open("abertos", true);
    expect(document.body.textContent).toContain("1 abertos agora");
  });
});
