import { describe, expect, it } from "vitest";
import { separarTemas, sugerir, temasEncontrados } from "@/lib/operon-para-voce";
import type { EditalPublicado } from "@/lib/operon-portal";

const agora = Date.parse("2026-12-30T12:00:00Z");
const edital = (id: string, fim: string, palavras: string[]) => ({
  id, titulo: "Chamada " + id, status_curadoria: "publicado", situacao: "aberto", categoria: null,
  areas: [], palavras_chave: palavras, termos_proximos: [],
  oe_rodada: [{ ordem: 1, abertura: "2026-12-01T00:00:00Z", prazo_fim: fim, resultado_em: null }],
}) as unknown as EditalPublicado;

describe("Para você", () => {
  it("separa temas sem repetir nem aceitar termos curtos", () => {
    expect(separarTemas("Micorrizas; micorrizas, TI\n clima ")).toEqual(["Micorrizas", "clima"]);
  });
  it("compara palavra inteira, sem acento e com plural simples", () => {
    const e = edital("a", "2027-02-01T00:00:00Z", ["Micorriza", "Agroecologia"]);
    expect(temasEncontrados(e, ["micorrizas", "ecologia"])).toEqual(["micorrizas"]);
  });
  it("ordena por temas em comum e depois pelo prazo, sem os encerrados", () => {
    const rows = [edital("tarde", "2027-03-01T00:00:00Z", ["clima"]), edital("cedo", "2027-01-10T00:00:00Z", ["clima"]),
      edital("dois", "2027-04-01T00:00:00Z", ["clima", "solo"]), edital("fechado", "2026-12-01T00:00:00Z", ["clima"])];
    expect(sugerir(rows, ["clima", "solo"], agora).map(s => s.edital.id)).toEqual(["dois", "cedo", "tarde"]);
    expect(sugerir(rows, [], agora).map(s => s.edital.id)).toEqual(["cedo", "tarde", "dois"]);
  });
});
