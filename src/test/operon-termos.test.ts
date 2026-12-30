import { describe, expect, it } from "vitest";
import { juntarTermos, separarTermos } from "@/lib/operon-termos";
import { filtrarPainel, type EditalPublicado } from "@/lib/operon-portal";

describe("Termos da curadoria", () => {
  it("separa, limpa espaços e remove repetidos sem diferenciar acento ou maiúscula", () => {
    expect(separarTermos(" Ecologia; solo ,ECOLOGIA\nóptica; optica;; ")).toEqual(["Ecologia", "solo", "óptica"]);
  });
  it("vazio vira lista vazia e a ida e volta preserva os termos", () => {
    expect(separarTermos("")).toEqual([]);
    expect(juntarTermos(undefined)).toBe("");
    const t = ["mudanças climáticas", "ecossistemas"];
    expect(separarTermos(juntarTermos(t))).toEqual(t);
  });
});

describe("Busca do portal", () => {
  const e = (extra: object) => ({
    id: "e", titulo: "Cátedra", numero: "29/2026", categoria: null, areas: [], status_curadoria: "publicado", situacao: "aberto", abrangencia: "nacional",
    oe_fonte: { slug: "capes", nome: "CAPES", esfera: "federal", uf: null }, oe_rodada: [{ ordem: 1, abertura: null, prazo_fim: "2099-01-01T00:00:00Z" }], ...extra,
  }) as unknown as EditalPublicado;
  const buscar = (linhas: EditalPublicado[], busca: string) => filtrarPainel(linhas, { busca, abrangencia: "__none__", fonte: "__none__", esfera: "__none__" } as never).abertos.length;
  it("encontra pela palavra-chave, mas não pelo termo próximo", () => {
    const linhas = [e({ palavras_chave: ["ecossistemas"], termos_proximos: ["saúde do solo"] })];
    expect(buscar(linhas, "Ecossistemas")).toBe(1);
    expect(buscar(linhas, "saude do solo")).toBe(0);
  });
  it("continua funcionando em ficha sem os campos novos", () => {
    expect(buscar([e({})], "catedra")).toBe(1);
  });
});
