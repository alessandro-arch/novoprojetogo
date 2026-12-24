import { describe, it, expect, vi } from "vitest";
import { act } from "react";
import { createRoot } from "react-dom/client";
import linhasReais from "./fixtures/finep-estruturada.json";
import { decidirContrapartida, documentoDaEvidencia, limitesPendentes, separarContrapartidas, textoEstruturado } from "@/lib/operon-contrapartidas";
import { agruparPorEdital, decidirElegibilidade, type LinhaExtracaoElegibilidade } from "@/lib/operon-propostas-elegibilidade";
import { PropostasElegibilidadeLista } from "@/components/operon/v21/PropostasElegibilidade";
vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: vi.fn(() => { throw new Error("Teste não pode acessar o banco"); }) } }));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: null }) }));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));
const linhas = linhasReais as unknown as LinhaExtracaoElegibilidade[];
const { vigentes, historico } = separarContrapartidas(linhas);
const clinica = vigentes.find(p => p.linha.oe_edital?.numero === "FINEP-1171625")!;
describe("Contrapartidas estruturadas reais Finep, consulta de 24/12/2026", () => {
  it("seleciona sete vigentes e sete superadas, preservando sucessoras e ignorando legado", () => {
    expect(vigentes).toHaveLength(7); expect(historico).toHaveLength(7);
    expect(new Set(vigentes.map(p => p.linha.edital_id)).size).toBe(7);
    expect(historico.every(p => vigentes.some(v => v.linha.id === p.dados.sucessora_id && v.linha.edital_id === p.linha.edital_id))).toBe(true);
    expect(separarContrapartidas([{ ...clinica.linha, campo: "contrapartida" }]).vigentes).toEqual([]);
    expect(separarContrapartidas([{ ...clinica.linha, status: "aprovado" }]).vigentes).toEqual([]);
    expect(separarContrapartidas([{ ...clinica.linha, valor: '{}' }]).erros).toHaveLength(1);
  });
  it("números desconhecidos não viram zero ou dispensa", () => {
    expect(vigentes.every(p => p.dados.percentual === null && p.dados.valor_minimo === null)).toBe(true);
    expect(textoEstruturado(null)).toBe("Não confirmado"); expect(textoEstruturado(0)).toBe("0");
    expect(vigentes.every(p => p.dados.exigencia === "obrigatoria")).toBe(true);
  });
  it("1171625 mantém lacuna dos limites; os seis demais trazem trechos parciais, não prova de todos os limites", () => {
    expect(limitesPendentes(clinica)).toBe(true); expect(clinica.dados.limites_evidencia).toBeNull();
    expect(clinica.dados.motivo_lacuna_limites).toMatch(/não localizado/);
    expect(vigentes.filter(p => p !== clinica).every(p => p.dados.limites_evidencia != null)).toBe(true);
  });
  it("evidências apontam somente a documentos reais do próprio edital", () => {
    expect(vigentes.every(p => documentoDaEvidencia(p, (p.dados.evidencias as Record<string, unknown>[])[0])?.id === p.dados.documento_id)).toBe(true);
    expect(documentoDaEvidencia(clinica, { documento_id: "ID inventado" })).toBeNull();
  });
  it("1336861 usa o Anexo 7 correto, mantém território e item sem inventar página ODT", () => {
    const grupo = agruparPorEdital(linhas).find(g => g.edital.numero === "FINEP-1336861")!;
    expect(grupo.propostas.every(p => p.territorio === "Todo Brasil" && p.pagina === null)).toBe(true);
    const coop = grupo.propostas.find(p => p.tipo_participante === "outra")!;
    expect(coop.documento?.id).toBe("810c3f7f-2e0d-43f5-b524-caaaad5d4590");
    expect(coop.documento?.legenda).toMatch(/Anexo 7/); expect(coop.documento?.url).toContain("f8f505cd-ae7a-1b66-88df-d168ab3a822e");
    const empresa = grupo.propostas.find(p => p.tipo_participante === "empresa" && p.papel === "proponente")!;
    expect(empresa.item).toBe("4.2");
    expect(decidirElegibilidade(empresa, "aprovar", "Curador").linha?.evidencias[0]).toMatchObject({ documento_id: "e3fe7500-1069-4993-b5eb-1cf9b5a6cd92", item: "4.2", pagina: null });
  });
  it("aprovação, correção e rejeição são independentes e não eliminam lacunas", () => {
    const original = JSON.stringify(clinica);
    expect(() => decidirContrapartida(clinica, "aprovar", "Curador", false)).toThrow(/Confira/);
    const d = decidirContrapartida(clinica, "aprovar", "Curador", true);
    expect(d.status).toBe("aprovado"); expect(d.dados?.percentual).toBeNull(); expect(d.dados?.motivo_lacuna_limites).toBe(clinica.dados.motivo_lacuna_limites);
    expect(decidirContrapartida(clinica, "corrigir", "Curador", true, { ...clinica.dados, responsavel_pelo_aporte: "Empresa proponente" }).dados?.responsavel_pelo_aporte).toBe("Empresa proponente");
    expect(decidirContrapartida(clinica, "rejeitar", "Curador", false).dados).toBeNull();
    expect(() => decidirContrapartida(historico[0], "aprovar", "Curador", true)).toThrow(/vigentes/);
    expect(JSON.stringify(clinica)).toBe(original);
  });
  it("exibe 22 elegibilidades, sete contrapartidas, sete históricos e revisão separada", () => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    const container = document.createElement("div"); document.body.appendChild(container); const root = createRoot(container);
    act(() => root.render(<PropostasElegibilidadeLista linhas={linhas} contrapartidas={linhas} curador="Curador" />));
    expect(container.querySelector('[aria-label="Resumo das propostas"]')?.textContent).toBe("Editais7Propostas22Permitidas14Condicionadas2Pendentes6");
    const artigos = [...container.querySelectorAll<HTMLElement>('article[aria-label="Proposta de contrapartida vigente"]')];
    expect(artigos).toHaveLength(7);
    expect([...container.querySelectorAll("summary")].filter(s => s.textContent === "Histórico de contrapartidas superadas (1)")).toHaveLength(7);
    const cartao = artigos.find(c => c.textContent?.includes("Limites ainda não comprovados"))!;
    const aprovar = [...cartao.querySelectorAll("button")].find(b => b.textContent === "Aprovar contrapartida")!;
    expect(aprovar.disabled).toBe(true);
    act(() => (cartao.querySelector('[role="checkbox"]') as HTMLButtonElement).click());
    act(() => aprovar.click());
    expect(cartao.textContent).toContain("Contrapartida aprovada nesta prévia");
    expect(container.textContent).toContain("0 de 22 revisadas nesta sessão. Nenhuma proposta é aprovada automaticamente.");
    expect(cartao.textContent).toContain("Limites ainda não comprovados: falta evidência específica.");
    act(() => root.unmount()); container.remove();
  });
});
