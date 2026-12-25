import { describe, it, expect, vi } from "vitest";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import dados from "./fixtures/cnpq-rascunhos.json";
import {
  avaliar, defCampo, lacunasDaFicha, linhasDaIA, separarVigentes, usarSelecionadas,
  type DocumentoFicha, type EditalFicha, type LinhaFicha, type RodadaFicha,
} from "@/lib/operon-ficha-propostas";
import { FichaPropostasView } from "@/components/operon/v21/FichaPropostas";
vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: vi.fn(() => { throw new Error("Teste não pode acessar o banco"); }), functions: { invoke: vi.fn(() => { throw new Error("Teste não pode chamar funções"); }) } } }));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: null }) }));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const editais = dados.editais as unknown as EditalFicha[];
const todas = dados.extracoes as unknown as LinhaFicha[];
const rodadasDe = (id: string) => (dados.rodadas as unknown as RodadaFicha[]).filter(r => r.edital_id === id);
const docsDe = (id: string) => (dados.documentos as unknown as DocumentoFicha[]).filter(d => d.edital_id === id);
const ficha = (numero: string) => {
  const edital = editais.find(e => e.numero === numero)!;
  const linhas = todas.filter(l => l.edital_id === edital.id), rodadas = rodadasDe(edital.id);
  const { vigentes, superadas } = separarVigentes(linhas);
  return { edital, linhas, rodadas, vigentes, superadas, avaliacoes: vigentes.map(l => avaliar(l, edital, rodadas)) };
};
const da = (f: ReturnType<typeof ficha>, campo: string) => f.avaliacoes.find(a => a.linha.campo === campo)!;

describe("Ficha com propostas: sete rascunhos reais do CNPq, consulta de 25/12/2026", () => {
  it("carrega os sete rascunhos e só a versão mais recente de cada campo entra na revisão corrente", () => {
    expect(editais).toHaveLength(7); expect(editais.every(e => e.status_curadoria === "rascunho" && e.oe_fonte?.slug === "cnpq")).toBe(true);
    const tudo = editais.map(e => ficha(e.numero!));
    expect(tudo.reduce((n, f) => n + f.vigentes.length, 0)).toBe(50);
    expect(tudo.reduce((n, f) => n + f.superadas.length, 0)).toBe(4);
    const f22 = ficha("22/2026");
    expect(f22.linhas).toHaveLength(10); expect(f22.vigentes).toHaveLength(6); expect(f22.superadas).toHaveLength(4);
    for (const s of f22.superadas) expect(Date.parse(s.created_at!)).toBeLessThan(Date.parse(f22.vigentes.find(v => v.campo === s.campo)!.created_at!));
  });
  it("ignora rejeitadas e superadas no JSON, e não confunde campo desconhecido", () => {
    const base = todas[0];
    const r = separarVigentes([{ ...base, id: "a", status: "descartado" }, { ...base, id: "b", campo: "contrapartida_estruturada", valor: '{"formato":"estruturado_v1","superado":true}' },
      { ...base, id: "c", campo: "contrapartida_estruturada", valor: '{"formato":"estruturado_v1"}' }, { ...base, id: "d", campo: "campo_novo_do_hermes" }]);
    expect(r.vigentes.map(l => l.id).sort()).toEqual(["c", "d"]); expect(r.superadas.map(l => l.id)).toEqual(["b"]);
    expect(defCampo("campo_novo_do_hermes").secao).toBe("outros");
    expect(defCampo("resumo_tldr").destino).toBe("resumo_tldr"); expect(defCampo("abrangencia").destino).toBe("abrangencia");
  });
  it("aponta as lacunas reais: o Hermes ainda não enviou TL;DR, requisitos, abrangência nem matriz", () => {
    for (const e of editais) {
      const f = ficha(e.numero!);
      const secoes = lacunasDaFicha(f.edital, f.rodadas, f.vigentes).map(l => l.secao);
      expect(secoes).toEqual(expect.arrayContaining(["resumo_tldr", "requisitos_ies", "abrangencia", "matriz"]));
      expect(secoes).not.toContain("cronograma"); expect(secoes).not.toContain("restricao_ies");
    }
    const f = ficha("40/2026");
    expect(lacunasDaFicha(f.edital, f.rodadas, f.vigentes).find(l => l.secao === "matriz")!.campoIA).toBeNull();
    expect(lacunasDaFicha({ ...f.edital, resumo_tldr: "Resumo curado." }, f.rodadas, f.vigentes).map(l => l.secao)).not.toContain("resumo_tldr");
  });
  it("27/2026: incompatibilidade jurídica não vai para o campo publicado e o prazo divergente é sinalizado, não aplicado", () => {
    const f = ficha("27/2026");
    const r = da(f, "restricao_ies_sugerida");
    expect(r.linha.valor).toBe("incompativel_juridicamente"); expect(r.selecionavel).toBe(false); expect(r.motivo).toMatch(/matriz/);
    const p = da(f, "prazo_submissao");
    expect(p.exibicao).toBe("01/02/2027"); expect(p.selecionavel).toBe(false); expect(p.avisos.join(" ")).toMatch(/03\/03\/2027/);
    expect(da(f, "base_legal_ict").selecionavel).toBe(false);
    expect(da(f, "hora_limite_sugerida").valorDestino).toBe("18:30");
  });
  it("40/2026: prazo coerente não gera aviso; restrição e horário podem ser selecionados; texto igual ao da ficha não", () => {
    const f = ficha("40/2026");
    expect(da(f, "prazo_submissao").avisos).toEqual([]);
    expect(da(f, "restricao_ies_sugerida").selecionavel).toBe(true);
    expect(da(f, "hora_limite_sugerida").valorDestino).toBe("23:59");
    expect(da(f, "objetivo").selecionavel).toBe(false); expect(da(f, "objetivo").motivo).toMatch(/Igual/);
    expect(da(f, "contrapartida").avisos.join(" ")).toMatch(/cortado/i);
  });
  it("nunca sobrescreve conteúdo curado nem reaproveita proposta já revisada", () => {
    const f = ficha("40/2026");
    const linha = f.vigentes.find(l => l.campo === "restricao_ies_sugerida")!;
    expect(avaliar(linha, { ...f.edital, restricao_ies: "somente_publicas" }, f.rodadas)).toMatchObject({ selecionavel: false, motivo: expect.stringMatching(/preservado/) });
    expect(avaliar({ ...linha, status: "aprovado" }, f.edital, f.rodadas).selecionavel).toBe(false);
    expect(avaliar({ ...linha, campo: "abrangencia", valor: "todo o Brasil" }, f.edital, f.rodadas).selecionavel).toBe(false);
    expect(avaliar({ ...linha, campo: "abrangencia", valor: "nacional", trecho_origem: "Abrangência nacional: participação de qualquer UF." }, f.edital, f.rodadas).selecionavel).toBe(true);
    expect(avaliar({ ...linha, campo: "hora_limite_sugerida", valor: "meio-dia" }, f.edital, f.rodadas).selecionavel).toBe(false);
    expect(avaliar({ ...linha, campo: "hora_limite_sugerida", valor: "17h" }, f.edital, [...f.rodadas, { ...f.rodadas[0], id: "x", ordem: 2 }]).selecionavel).toBe(false);
  });
  it("usar sugestões selecionadas não aprova nem altera as propostas, e recusa o que não pode ser usado", () => {
    const f = ficha("27/2026");
    const antes = JSON.stringify(f.linhas);
    const ids = [da(f, "hora_limite_sugerida").linha.id, da(f, "restricao_ies_sugerida").linha.id, da(f, "contrapartida").linha.id, "inexistente"];
    const r = usarSelecionadas(f.avaliacoes, ids);
    expect(r.emUso.map(e => e.destino).sort()).toEqual(["contrapartida", "hora_declarada"]);
    expect(r.recusadas).toHaveLength(2);
    expect(usarSelecionadas(f.avaliacoes, [ids[0]], r.emUso).recusadas[0].motivo).toMatch(/outra sugestão/);
    expect(JSON.stringify(f.linhas)).toBe(antes); expect(f.linhas.every(l => l.status === "pendente")).toBe(true);
  });
  it("IA só complementa os campos permitidos e nunca traz valor em reais", () => {
    const s = { resumo_tldr: { valor: "Resumo.", trecho_origem: "t", atual_vazio: true, atual_cortado: false }, objetivo: { valor: "Objetivo.", trecho_origem: "t", atual_vazio: false, atual_cortado: true },
      valor_total_reais: { valor: "100", trecho_origem: "t", atual_vazio: true, atual_cortado: false } };
    expect(linhasDaIA("e", s, ["resumo_tldr"]).map(l => l.campo)).toEqual(["resumo_tldr"]);
    expect(linhasDaIA("e", s, null).map(l => l.campo)).toEqual(["resumo_tldr", "objetivo"]);
    expect(linhasDaIA("e", s, null).every(l => l.origem === "ia" && l.status === "pendente")).toBe(true);
  });
});

describe("Ficha com propostas na tela", () => {
  const montar = async (numero: string, gerar = vi.fn()) => {
    const f = ficha(numero);
    const el = document.createElement("div"); document.body.appendChild(el);
    const root = createRoot(el);
    await act(async () => root.render(<MemoryRouter><QueryClientProvider client={new QueryClient()}>
      <FichaPropostasView edital={f.edital} linhas={f.linhas} rodadas={f.rodadas} documentos={docsDe(f.edital.id)} curador="Curadora" gerar={gerar} /></QueryClientProvider></MemoryRouter>));
    const botao = (nome: RegExp) => [...el.querySelectorAll("button")].find(b => nome.test(b.textContent ?? ""))!;
    return { el, f, gerar, botao, fim: () => act(async () => root.unmount()) };
  };
  it("mostra as propostas ao abrir, com status e evidência, sem chamar IA nem banco", async () => {
    const t = await montar("40/2026");
    expect(t.el.querySelectorAll("article[aria-label^='Proposta:']")).toHaveLength(t.f.vigentes.length);
    expect(t.el.textContent).toContain("Proposta do Hermes"); expect(t.el.textContent).toContain("Aguardando revisão");
    expect(t.el.textContent).toContain("Abrir o documento oficial"); expect(t.el.textContent).toContain("Lacuna em Resumo (TL;DR)");
    expect(t.botao(/Usar sugestões selecionadas/).disabled).toBe(true);
    expect(t.gerar).not.toHaveBeenCalled();
    await t.fim();
  });
  it("selecionar e usar leva a sugestão para a revisão sem aprovar a proposta", async () => {
    const t = await montar("40/2026");
    const hora = t.f.vigentes.find(l => l.campo === "hora_limite_sugerida")!;
    await act(async () => (t.el.querySelector(`[id="usar-${hora.id}"]`) as HTMLElement).click());
    expect(t.botao(/Usar sugestões selecionadas \(1\)/).disabled).toBe(false);
    await act(async () => t.botao(/Usar sugestões selecionadas/).click());
    expect(t.el.textContent).toContain("Em uso nesta revisão, não aprovada"); expect(t.el.textContent).toContain("Nada foi salvo");
    expect(t.el.textContent).not.toContain("Aprovada pela curadoria");
    await t.fim();
  });
  it("Gerar com IA pede só as lacunas e as sugestões chegam marcadas como IA", async () => {
    const gerar = vi.fn(async () => ({ propostas: { resumo_tldr: { valor: "Resumo de teste.", trecho_origem: "Trecho.", atual_vazio: true, atual_cortado: false },
      restricao_ies: { valor: "somente_publicas", trecho_origem: "Trecho.", atual_vazio: true, atual_cortado: false } } }));
    const t = await montar("40/2026", gerar);
    await act(async () => t.botao(/Gerar com IA para as lacunas/).click());
    expect(gerar).toHaveBeenCalledWith(t.f.edital.id, false);
    expect(t.el.textContent).toContain("Sugerido pela IA"); expect(t.el.textContent).toContain("Resumo de teste.");
    expect(t.el.textContent).not.toContain("Somente IES públicas");
    await t.fim();
  });
});
