import { describe, expect, it } from "vitest";
import reais from "./fixtures/cnpq-22-curadoria.json";
import { extracoesDaCuradoria, separarVigentes, textoLegivel, trechoLegivel, type LinhaCuradoria, type LinhaFicha } from "@/lib/operon-ficha-propostas";

const linhas = reais as LinhaCuradoria[];
const semJson = (t: string) => expect(t).not.toMatch(/[{}]|superado|sucessora_id|\\"/);

describe("Curadoria: registros reais do CNPq 22/2026", () => {
  const r = extracoesDaCuradoria(linhas);

  it("descarta o registro superado mais recente e fica com a sucessora válida", () => {
    expect(r.quem_pode.corrente?.id).toBe("ad69b580-6a1b-4c9a-ba1f-0a6e1c352d76");
    expect(r.contrapartida.corrente?.id).toBe("bbc5ed76-9748-4ef5-89c9-958713b95f89");
    expect(r.recursos.corrente?.id).toBe("8af92265-e3e8-48ec-af17-d9e8920d1c4e");
    expect(r.objetivo.corrente?.id).toBe("7907f476-6e41-4485-be7b-4a85d16d2332");
  });

  it("mostra e aplica somente texto legível", () => {
    expect(r.quem_pode.texto).toBe("3.2.1 - O responsável pela apresentação da proposta deverá, obrigatoriamente: - a) ter seu currículo cadastrado na.");
    expect(r.contrapartida.texto.startsWith("b) despesas de rotina")).toBe(true);
    for (const campo of Object.keys(r)) {
      semJson(r[campo].texto); semJson(r[campo].trecho);
      expect(r[campo].aplicavel).toBe(true);
    }
  });

  it("mantém as superadas no histórico, em texto, sem JSON bruto", () => {
    expect(r.quem_pode.historico.map(h => h.linha.id)).toEqual(["2d1d4275-1e8b-4ebe-9b66-df695fe29e93"]);
    expect(r.contrapartida.historico.map(h => h.linha.id)).toEqual(["b1aaf9e9-e7b9-4260-aa56-c4f0f960eeda"]);
    expect(r.requisitos_ies.historico).toEqual([]);
    for (const campo of Object.keys(r)) for (const h of r[campo].historico) {
      semJson(h.texto); semJson(h.trecho);
      expect(h.motivo).toContain("Superada");
    }
    expect(r.quem_pode.historico[0].texto).toContain("3.2.1 - O responsável");
  });
});

describe("Curadoria: regras para qualquer fonte e campo", () => {
  const base = { trecho_origem: null, confianca: "alta", status: "pendente" };
  it("sem sucessora válida, não há proposta corrente nem aplicação", () => {
    const r = extracoesDaCuradoria([{ ...base, id: "a", campo: "objetivo", valor: '{"conteudo":"Texto antigo","superado":true,"sucessora_id":null}', created_at: "2026-12-18T00:00:00Z" }]);
    expect(r.objetivo.corrente).toBeNull();
    expect(r.objetivo.aplicavel).toBe(false);
    expect(r.objetivo.historico).toHaveLength(1);
  });
  it("bloqueia conteúdo inválido: JSON sem texto, lista ou JSON quebrado", () => {
    for (const valor of ['{"exigencia":"nao_informado","percentual":null}', '["a","b"]', '{"conteudo": "cortado']) {
      const r = extracoesDaCuradoria([{ ...base, id: "a", campo: "contrapartida", valor, created_at: "2026-12-18T00:00:00Z" }]);
      expect(r.contrapartida.aplicavel).toBe(false);
      expect(r.contrapartida.texto).toBe("");
      expect(r.contrapartida.motivo).toContain("inválido");
    }
  });
  it("proposta rejeitada não é corrente; sem indicação de sucessora vale a mais recente", () => {
    const r = extracoesDaCuradoria([
      { ...base, id: "nova", campo: "recursos", valor: "R$ 2", created_at: "2026-12-20T00:00:00Z", status: "descartado" },
      { ...base, id: "meio", campo: "recursos", valor: "R$ 1", created_at: "2026-12-19T00:00:00Z" },
      { ...base, id: "velha", campo: "recursos", valor: "R$ 0,50", created_at: "2026-12-18T00:00:00Z" },
    ]);
    expect(r.recursos.corrente?.id).toBe("meio");
    expect(r.recursos.historico.map(h => h.linha.id)).toEqual(["nova", "velha"]);
  });
  it("abre envelopes aninhados e nunca devolve JSON", () => {
    expect(textoLegivel('{"conteudo":"{\\"texto\\":\\"Olá\\"}."}')).toBe("Olá");
    expect(textoLegivel("Texto simples")).toBe("Texto simples");
    expect(textoLegivel('{"a":1}')).toBeNull();
    expect(trechoLegivel('{"texto": "Trecho real...", "superado": true, "sucessora_id": "ad69b580-6a1b')).toBe("Trecho real...");
    expect(trechoLegivel('{"sem": "texto"')).toBe("");
  });
  it("a prévia v2.2 escolhe a mesma sucessora", () => {
    const { vigentes, superadas } = separarVigentes(linhas.map(l => ({ ...l, edital_id: "e", url_origem: null, documento_id: null, pagina: null })) as LinhaFicha[]);
    expect(vigentes.find(l => l.campo === "quem_pode")?.id).toBe("ad69b580-6a1b-4c9a-ba1f-0a6e1c352d76");
    expect(superadas).toHaveLength(4);
  });
});
