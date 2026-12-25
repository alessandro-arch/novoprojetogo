import { describe, expect, it } from "vitest";
import { CONSULTAR_CONTRAPARTIDA, contrapartidaPublica } from "@/lib/operon-contrapartida-publica";

const curada = { verificado_por: "curador", verificado_em: "2026-12-25T00:00:00Z" };
const exibir = (contrapartida: string | null) => contrapartidaPublica({ ...curada, contrapartida });
const estruturada = (d: Record<string, unknown>) => exibir(JSON.stringify({ formato: "estruturado_v1", ...d }));
describe("Contrapartida pública, igual para todas as fontes", () => {
  it("mostra apenas modalidade e condições da exigência obrigatória confirmada", () => {
    expect(exibir("Contrapartida financeira obrigatória de 10% sobre o valor solicitado, pela executora.")).toBe("Financeira de 10% sobre o valor solicitado, pela executora.");
  });
  it.each(["Contrapartida não exigida", "Não será exigida contrapartida.", "Sem exigência de contrapartida."])("dispensa explícita: %s", texto => {
    expect(exibir(texto)).toBe("Contrapartida não exigida");
  });
  it.each([null, "", "Não informado", "Contrapartida financeira obrigatória de...", "Contrapartida dispensada para ICTs públicas.", "Contrapartida financeira obrigatória, dispensada para ICTs públicas.", "Contrapartida facultativa", "{inválido", "[]", "Não há contrapartida conhecida"])("não presume fatos: %s", texto => {
    expect(exibir(texto)).toBe(CONSULTAR_CONTRAPARTIDA);
  });
  it("publicação não substitui autoria e conferência humanas", () => {
    expect(contrapartidaPublica({ contrapartida: "Contrapartida não exigida" })).toBe(CONSULTAR_CONTRAPARTIDA);
    expect(contrapartidaPublica({ ...curada, verificado_por: null, contrapartida: "Contrapartida não exigida" })).toBe(CONSULTAR_CONTRAPARTIDA);
  });
  it("preserva condições por participante e não inventa números nulos", () => {
    expect(estruturada({ exigencia: "obrigatoria", modalidade: "financeira", percentual: null, valor_minimo: null, condicoes_aplicaveis: ["Aporte exclusivo da empresa executora"] })).toBe("Financeira · Aporte exclusivo da empresa executora");
  });
  it("exibe percentual somente com base de cálculo", () => {
    expect(estruturada({ exigencia: "obrigatoria", modalidade: "financeira", percentual: 10 })).toBe(CONSULTAR_CONTRAPARTIDA);
    expect(estruturada({ exigencia: "obrigatoria", modalidade: "financeira", percentual: 10, base_de_calculo: "valor solicitado" })).toBe("Financeira · 10% sobre valor solicitado");
  });
  it("dispensa estruturada exige declaração documental explícita", () => {
    expect(estruturada({ exigencia: "dispensada" })).toBe(CONSULTAR_CONTRAPARTIDA);
    expect(estruturada({ exigencia: "dispensada", evidencias: [{ trecho: "Contrapartida não exigida." }] })).toBe("Contrapartida não exigida");
  });
  it.each([{ superado: true }, { status: "pendente" }, { motivo_lacuna: "Tabela não localizada" }, { condicoes: [{ papel: "executora" }] }, { faixas_de_faturamento: [{ percentual: null }] }])("não publica JSON, pendência ou regra incompleta: %j", dados => {
    expect(estruturada({ exigencia: "obrigatoria", modalidade: "financeira", ...dados })).toBe(CONSULTAR_CONTRAPARTIDA);
  });
});