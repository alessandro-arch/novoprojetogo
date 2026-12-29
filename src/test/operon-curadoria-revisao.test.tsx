import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import dados from "./fixtures/rascunhos-todas-fontes.json";
import EditalCuradoriaDetail from "@/components/operon/EditalCuradoriaDetail";
import { CAMPOS_REVISAO, RESTRICOES_FORM, revisaoDaCuradoria } from "@/lib/operon-curadoria-revisao";
import { cortado, superadaNoJson, type EditalFicha, type LinhaFicha, type RodadaFicha } from "@/lib/operon-ficha-propostas";
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// Cópia dos rascunhos reais de todas as fontes, consultada em 25/12/2026. Nenhum teste acessa o banco.
const mocks = vi.hoisted(() => ({ update: vi.fn(), extractUpdate: vi.fn(), invoke: vi.fn(), toast: vi.fn(), tabelas: {} as Record<string, unknown[]> }));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: "curador1" } }) }));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: mocks.toast }) }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc: async () => ({ data: true, error: null }), functions: { invoke: mocks.invoke },
  from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null, error: null }), order: async () => ({ data: [], error: null }) }) }) }) } }));
vi.mock("@/pages/editais/CuradoriaPage", () => ({
  oe: { from: (table: string) => ({
    select: () => ({ eq: () => ({ in: () => ({ order: async () => ({ data: mocks.tabelas[table] ?? [], error: null }) }), order: async () => ({ data: mocks.tabelas[table] ?? [], error: null }) }) }),
    update: (payload: unknown) => ({ eq: async () => { (table === "oe_edital" ? mocks.update : mocks.extractUpdate)(payload); return { error: null }; } }),
  }) },
  fmtData: (v: string | null) => v ?? "", rodadaVigente: () => null, situacaoEdital: (e: { situacao: string | null }) => e.situacao, SITUACOES: {}, semNumero: () => false,
  exigeConfirmacaoSemRodadas: () => false,
}));

const editais = dados.editais as unknown as EditalFicha[];
const doEdital = (e: EditalFicha) => ({
  edital: e, linhas: dados.extracoes.filter(l => l.edital_id === e.id) as LinhaFicha[],
  rodadas: dados.rodadas.filter(r => r.edital_id === e.id) as unknown as RodadaFicha[],
});
const cnpq22 = editais.find(e => e.oe_fonte?.slug === "cnpq" && e.numero === "22/2026")!;
const JSON_BRUTO = /^[[{]|superado|sucessora_id|\\"/;

describe("Curadoria atual: regras de carregamento com os rascunhos reais", () => {
  it("CNPq 22/2026: TL;DR e requisitos entram como sugestão; textos cortados não entram", () => {
    const f = doEdital(cnpq22), r = revisaoDaCuradoria(f.edital, f.rodadas, f.linhas);
    expect(r.itens.resumo_tldr.situacao).toBe("sugestao");
    expect(r.itens.resumo_tldr.valorProposto).toMatch(/^Chamada CNPq\/MIR nº 22\/2026/);
    expect(r.itens.requisitos_ies.situacao).toBe("sugestao");
    expect(r.itens.recursos).toMatchObject({ situacao: "conteudo", atual: "R$ 1.000.000,00" });
    for (const campo of ["objetivo", "quem_pode"] as const) {
      expect(r.itens[campo].situacao).toBe("revisar");
      expect(r.itens[campo].valorProposto).toBeNull();
      expect(r.itens[campo].alertas.join(" ")).toMatch(/cortado/);
    }
    expect(r.itens.contrapartida).toMatchObject({ situacao: "revisar", valorProposto: null });
    expect(r.itens.contrapartida.textoIncompleto).toMatch(/^b\) despesas de rotina/);
    expect(r.prazos.find(p => p.rotulo === "Prazo de submissão")).toMatchObject({ exibicao: "15/02/2027", situacao: "confere" });
    expect(r.papeis.length).toBeGreaterThan(0);
    expect(r.contrapartidas[0]).toMatchObject({ exigencia: "Obrigatória", modalidade: null });
    expect(r.contrapartidas[0].lacuna).toMatch(/não declarados no edital/);
  });

  it.each(editais.map(e => [`${e.oe_fonte?.slug} ${e.numero} ${e.titulo.slice(0, 40)}`, e] as const))("%s: só carrega proposta vigente, legível, completa e em campo vazio", (_nome, e) => {
    const f = doEdital(e), r = revisaoDaCuradoria(f.edital, f.rodadas, f.linhas);
    for (const { campo } of CAMPOS_REVISAO) {
      const it = r.itens[campo];
      if (it.situacao === "sugestao") expect(it.atual).toBeNull();
      if (it.atual) expect(["conteudo", "alternativa", "revisar"]).toContain(it.situacao);
      for (const texto of [it.valorProposto, it.textoIncompleto, it.exibicaoProposta, it.evidencia]) if (texto) expect(texto).not.toMatch(JSON_BRUTO);
      if (!it.valorProposto) continue;
      expect(it.linha && !superadaNoJson(it.linha) && it.linha.status === "pendente").toBe(true);
      expect(cortado(it.valorProposto)).toBe(false);
      if (campo === "restricao_ies") expect(RESTRICOES_FORM).toContain(it.valorProposto);
      if (campo === "abrangencia") expect(["estadual", "nacional", "internacional"]).toContain(it.valorProposto);
    }
    for (const p of r.prazos) expect(p.exibicao).not.toMatch(JSON_BRUTO);
  });

  it("classificação inconsistente não vira sugestão (CNPq 40/2026: empresa executora x texto restrito a ICT)", () => {
    const f = doEdital(editais.find(e => e.oe_fonte?.slug === "cnpq" && e.numero === "40/2026")!), r = revisaoDaCuradoria(f.edital, f.rodadas, f.linhas);
    for (const campo of ["resumo_tldr", "requisitos_ies", "restricao_ies"] as const) {
      expect(r.itens[campo].valorProposto).toBeNull();
      expect(r.itens[campo].alertas.join(" ")).toMatch(/Divergência institucional/);
    }
  });

  it("conteúdo existente é preservado e a proposta válida vira alternativa, não substituição", () => {
    const f = doEdital(cnpq22);
    const r = revisaoDaCuradoria({ ...f.edital, resumo_tldr: "Resumo antigo da ficha..." }, f.rodadas, f.linhas);
    expect(r.itens.resumo_tldr).toMatchObject({ situacao: "alternativa", atual: "Resumo antigo da ficha..." });
    expect(r.itens.resumo_tldr.alertas.join(" ")).toMatch(/cortado/);
    expect(revisaoDaCuradoria({ ...f.edital, resumo_tldr: '{"texto":"x","superado":true}' }, f.rodadas, f.linhas).itens.resumo_tldr.alertas.join(" ")).toMatch(/formato inválido/);
  });
});

describe("Curadoria atual: tela com o CNPq 22/2026 real", () => {
  let root: Root | undefined;
  const esperar = async (assertion: () => void) => { for (let i = 0; i < 50; i++) { try { assertion(); return; } catch { await act(async () => { await new Promise(r => setTimeout(r, 10)); }); } } assertion(); };
  const botao = (rotulo: RegExp | string) => [...document.querySelectorAll("button")].find(b => typeof rotulo === "string" ? b.textContent?.trim() === rotulo : rotulo.test(b.textContent ?? ""));
  const clicar = async (rotulo: RegExp | string) => { const b = botao(rotulo); if (!b) throw new Error(String(rotulo)); await act(async () => b.click()); };
  const campo = (id: string) => document.getElementById(id) as HTMLTextAreaElement;
  const abrir = async () => {
    const f = doEdital(cnpq22);
    mocks.tabelas = { oe_extracao: f.linhas, oe_rodada: f.rodadas, oe_documento: dados.documentos.filter(d => d.edital_id === cnpq22.id) };
    const el = document.createElement("div"); document.body.append(el); root = createRoot(el);
    await act(async () => root?.render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><EditalCuradoriaDetail edital={{ ...(cnpq22 as never as Record<string, unknown>), areas: [] } as never} /></QueryClientProvider>));
    await esperar(() => expect(campo("resumo-tldr").value).toMatch(/^Chamada CNPq\/MIR nº 22\/2026/));
  };
  beforeEach(() => vi.clearAllMocks());
  afterEach(async () => { await act(async () => root?.unmount()); document.body.innerHTML = ""; });

  it("abre com as propostas carregadas, sem IA, sem gravação e sem JSON", async () => {
    await abrir();
    expect(document.querySelector('[data-campo="resumo_tldr"]')?.getAttribute("data-situacao")).toBe("pendente");
    expect(document.querySelector('[data-campo="requisitos_ies"]')?.getAttribute("data-situacao")).toBe("pendente");
    expect(document.querySelector('[data-campo="recursos"]')?.getAttribute("data-situacao")).toBe("ficha");
    expect(campo("campo-quem_pode").value).toBe(cnpq22.quem_pode);
    expect(campo("campo-contrapartida").value).toBe("");
    expect(document.body.textContent).toContain("Nada foi salvo, aprovado ou publicado.");
    expect(document.body.textContent).not.toMatch(/superado|sucessora_id|\{"/);
    for (const t of document.querySelectorAll("textarea")) expect(t.value).not.toMatch(JSON_BRUTO);
    expect(mocks.invoke).not.toHaveBeenCalled(); expect(mocks.update).not.toHaveBeenCalled(); expect(mocks.extractUpdate).not.toHaveBeenCalled();
    expect(document.body.textContent).not.toContain("Alterações não salvas");
  });

  it("sugestão não revisada fica fora do salvamento", async () => {
    await abrir();
    await clicar("Salvar como em revisão");
    await esperar(() => expect(mocks.update).toHaveBeenCalledWith(expect.objectContaining({ status_curadoria: "em_revisao", resumo_tldr: null, requisitos_ies: null, restricao_ies: null })));
    expect(mocks.extractUpdate).not.toHaveBeenCalled();
  });

  it("uma única ação revisa as selecionadas, com exceção desmarcada, e só o salvamento grava", async () => {
    await abrir();
    const excecao = document.getElementById("incluir-restricao_ies")!;
    await act(async () => excecao.click());
    await clicar(/^Revisar sugestões selecionadas \(2\)$/);
    expect(mocks.update).not.toHaveBeenCalled();
    expect(document.querySelector('[data-campo="resumo_tldr"]')?.getAttribute("data-situacao")).toBe("revisada");
    expect(document.querySelector('[data-campo="restricao_ies"]')?.getAttribute("data-situacao")).toBe("pendente");
    expect(document.body.textContent).toContain("Alterações não salvas");
    await clicar("Salvar como em revisão");
    await esperar(() => expect(mocks.update).toHaveBeenCalledWith(expect.objectContaining({
      status_curadoria: "em_revisao", resumo_tldr: expect.stringMatching(/^Chamada CNPq\/MIR nº 22\/2026/), requisitos_ies: expect.stringMatching(/Diretório de Instituições do CNPq/), restricao_ies: null,
    })));
    expect(mocks.update).toHaveBeenCalledTimes(1);
    expect(mocks.extractUpdate).not.toHaveBeenCalled();
  });

  it("publicar não grava decisão sobre propostas estruturadas nem sobre histórico superado", async () => {
    await abrir();
    expect(botao("Aprovar e publicar")?.disabled).toBe(true);
    // Explicit synthetic reviewer edit; not a correction of the real edital fixture.
    const input = campo("campo-objetivo");
    const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set;
    await act(async () => { setter?.call(input, "Objetivo sintético completo e revisado nesta simulação."); input.dispatchEvent(new Event("input", { bubbles: true })); });
    await esperar(() => expect(botao("Aprovar e publicar")?.disabled).toBe(false));
    await clicar("Aprovar e publicar");
    await esperar(() => expect(mocks.update).toHaveBeenCalledWith(expect.objectContaining({ status_curadoria: "publicado" })));
    const textuais = doEdital(cnpq22).linhas.filter(l => ["objetivo", "recursos", "quem_pode", "requisitos_ies", "contrapartida"].includes(l.campo) && !superadaNoJson(l));
    await esperar(() => expect(mocks.extractUpdate).toHaveBeenCalledTimes(textuais.length));
  });
});
