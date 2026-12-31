import { describe, expect, it } from "vitest";
import { PERFIL_VAZIO, dadosDoOrcid, lerLattes, lerOrcid, perfilCompleto } from "@/lib/operon-perfil";

describe("perfil do pesquisador", () => {
  it("confere o dígito do ORCID", () => {
    expect(lerOrcid("https://orcid.org/0000-0002-1825-0097")).toBe("0000-0002-1825-0097");
    expect(lerOrcid("0000-0002-1825-0098")).toBe("");
  });
  it("aceita link ou número do Lattes e recusa outro endereço", () => {
    expect(lerLattes("1234567890123456")).toBe("http://lattes.cnpq.br/1234567890123456");
    expect(lerLattes("https://busca-cv-lattes.cnpq.br/curriculo/1234567890123456")).toBe("http://lattes.cnpq.br/1234567890123456");
    expect(lerLattes("https://exemplo.com/1234567890123456")).toBe("");
  });
  it("lê bio e palavras-chave do registro público", () => {
    expect(dadosDoOrcid({ person: { biography: { content: " Pesquisa " }, keywords: { keyword: [{ content: "solo; clima" }] } } }))
      .toEqual({ bio: "Pesquisa", palavras_chave: ["solo", "clima"] });
    expect(dadosDoOrcid({})).toEqual({ bio: "", palavras_chave: [] });
  });
  it("só considera completo com todas as respostas", () => {
    expect(perfilCompleto(PERFIL_VAZIO)).toBe(false);
  });
});
