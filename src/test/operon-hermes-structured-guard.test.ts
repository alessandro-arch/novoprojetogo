import { describe, expect, it } from "vitest";
import type { EditalRow } from "@/pages/editais/CuradoriaPage";
import { analisarEdital, filaDoLote, payloadPublicacao } from "@/lib/operon-curadoria-lote";
import { revisaoDaCuradoria } from "@/lib/operon-curadoria-revisao";
import type { EditalFicha, LinhaFicha, RodadaFicha } from "@/lib/operon-ficha-propostas";

const AGORA = Date.parse("2026-12-25T12:00:00Z");
const curado = "Pesquisadores vinculados a instituição elegível, observados os requisitos específicos de cada papel.";
const texto = "Qualquer instituição e pesquisador pode participar desta chamada independentemente de requisitos institucionais. Todos os papéis são permitidos.";
const edital = (quem_pode: string | null): EditalRow => ({
  id: "edital-sintetico", fonte_id: "fonte-sintetica", numero: "01/2099", ano: 2099, titulo: "Edital sintético",
  categoria: null, situacao: "aberto", status_curadoria: "rascunho", url_oficial: null, visto_ultima_vez_em: null,
  resumo_tldr: "Resumo", objetivo: "Pesquisa", recursos: null, quem_pode, contrapartida: null, areas: [],
  requisitos_ies: null, restricao_ies: null, abrangencia: null, oe_fonte: { slug: "capes", nome: "CAPES" },
  oe_rodada: [{ id: "rodada-sintetica", ordem: 1, abertura: "2026-12-01T00:00:00Z", prazo_fim: "2027-02-01T00:00:00Z" }],
});
const proposta = (valor: string): LinhaFicha => ({
  id: "extracao-sintetica", edital_id: "edital-sintetico", campo: "quem_pode", valor,
  trecho_origem: "Participação condicionada ao cumprimento dos requisitos institucionais.",
  url_origem: null, documento_id: null, pagina: null, confianca: null, status: "pendente",
  created_at: "2026-12-25T10:00:00Z",
});
const estruturada = proposta(JSON.stringify({ texto, participantes: [{ tipo_participante: "ies", papel: "executora", estado: "proibido", natureza: "privada_com_fins_lucrativos" }] }));
const lote = (e: EditalRow, p: LinhaFicha) => filaDoLote([e], { [e.id]: [p] }, {}, AGORA).analises[0];

describe("Hotfix: sugestões estruturadas do Hermes exigem revisão dos papéis", () => {
  it.each([null, "Pesquisadores vinculados a ..."])("bloqueia publicação quando a ficha não tem elegibilidade completa: %s", atual => {
    const e = edital(atual), a = lote(e, estruturada);
    expect(a.campos.quem_pode).toBeUndefined();
    expect(a.substituicoes.quem_pode).toBeUndefined();
    expect(a.marcar.some(m => m.campo === "quem_pode")).toBe(false);
    expect(a.grupo).toBe("pendencias");
    expect(a.criticas.some(c => c.tema === "elegibilidade" && /Proposta estruturada por participante/.test(c.texto))).toBe(true);
    expect(() => payloadPublicacao(a, "2026-12-25T12:00:00Z", "curador-sintetico")).toThrow(/pendência crítica/);
  });
  it("preserva texto completo já curado e não marca nova proposta sem revisão", () => {
    const e = edital(curado), a = analisarEdital(e, [estruturada], AGORA);
    expect(a.campos.quem_pode).toBeUndefined();
    expect(a.substituicoes.quem_pode).toBeUndefined();
    expect(a.sintese.find(x => x.chave === "quem_pode")).toMatchObject({ texto: curado, origem: "curado" });
    expect(a.marcar.some(m => m.campo === "quem_pode")).toBe(false);
  });
  it("não carrega a sugestão estruturada nem na revisão individual automática", () => {
    const e = edital(null);
    const r = revisaoDaCuradoria(e as EditalFicha, e.oe_rodada as RodadaFicha[], [estruturada]).itens.quem_pode;
    expect(r.valorProposto).toBeNull();
    expect(r.alertas.some(x => /Proposta estruturada por participante/.test(x))).toBe(true);
  });
  it("mantém a sugestão legada em texto simples", () => {
    const a = lote(edital(null), proposta(curado));
    expect(a.campos.quem_pode).toBe(curado);
    expect(a.grupo).toBe("abertos");
    expect(payloadPublicacao(a, "2026-12-25T12:00:00Z", "curador-sintetico").quem_pode).toBe(curado);
    expect(a.marcar).toContainEqual({ id: "extracao-sintetica", campo: "quem_pode", status: "aprovado" });
  });
});
