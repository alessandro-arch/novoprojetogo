import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { EditalRow } from "@/pages/editais/CuradoriaPage";
import { conferirFicha, filaHomologacao, gravacaoHomologacao, prazoDoResumoDiverge, restricaoDiverge, type Preenchimento } from "@/lib/operon-homologacao";
import HomologacaoLote from "@/components/operon/HomologacaoLote";
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const mocks = vi.hoisted(() => ({ linhas: [] as unknown[], erro: null as null | { code: string }, escritas: [] as { t: string; op: string; p: unknown }[], invoke: vi.fn(), toast: vi.fn(), simulando: false }));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: "curador" } }) }));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: mocks.toast }) }));
vi.mock("@/lib/view-as", async (o) => ({ ...(await o<Record<string, unknown>>()), useModoVisualizacao: () => mocks.simulando }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: {
  functions: { invoke: mocks.invoke },
  from: (t: string) => {
    const b: Record<string, unknown> = {}; let escrita = false;
    Object.assign(b, { select: () => b, order: () => b, range: () => b, eq: () => b, in: () => b,
      update: (p: unknown) => { escrita = true; mocks.escritas.push({ t, op: "update", p }); return b; }, insert: (p: unknown) => { escrita = true; mocks.escritas.push({ t, op: "insert", p }); return b; },
      then: (ok: (r: unknown) => unknown) => ok(escrita ? { data: [{ id: "x" }], error: null } : { data: mocks.linhas, error: mocks.erro }) });
    return b;
  },
} }));

const cheia = (id: string, extra: Partial<EditalRow> = {}): EditalRow => ({
  id, fonte_id: "f", numero: "1", ano: 2026, titulo: `Edital ${id}`, categoria: null, situacao: "aberto", status_curadoria: "rascunho", url_oficial: null, visto_ultima_vez_em: null,
  resumo_tldr: "Apoia pesquisa. Submissão até 31/12/2098.", objetivo: "Apoiar.", recursos: "R$ 1.", quem_pode: "Doutores.", contrapartida: "Não há.", areas: ["Ecologia"], palavras_chave: ["solo"], termos_proximos: ["bioinsumos"],
  requisitos_ies: "ICT.", restricao_ies: "sem_restricao", abrangencia: "nacional", valor_total_reais: 1, valor_tipo: "total",
  oe_fonte: { slug: "cnpq", nome: "CNPq" } as EditalRow["oe_fonte"], oe_rodada: [{ ordem: 1, abertura: null, prazo_fim: "2098-12-31T23:59:00-03:00" }], ...extra,
});
const l = (edital_id: string, campo: string, estado: Preenchimento["estado"], valor: unknown = null): Preenchimento => ({ edital_id, campo, estado, valor, trecho: null, motivo: null });

describe("Conferência automática", () => {
  it("aponta o prazo antigo no resumo e a restrição que contradiz o público", () => {
    expect(prazoDoResumoDiverge("Submissão até 30/12/2026.", "2027-04-28T23:59:00-03:00")).toContain("28/04/2027");
    expect(prazoDoResumoDiverge("Submissão até 28/04/2027.", "2027-04-28T23:59:00-03:00")).toBeNull();
    expect(prazoDoResumoDiverge("Cadastro até 15/01/2027; propostas até as 18h de 28/04/2027.", "2027-04-28T23:59:00-03:00")).toBeNull();
    expect(restricaoDiverge("sem_restricao", "ICT pública ou privada sem fins lucrativos.")).toBeTruthy();
    expect(restricaoDiverge("sem_restricao", "ICT privada, com ou sem fins lucrativos.")).toBeNull();
    expect(restricaoDiverge("exclui_privadas_com_fins_lucrativos", "privada sem fins lucrativos")).toBeNull();
  });
  it("não consta vale para campo opcional, nunca para o público elegível", () => {
    const c = conferirFicha(cheia("a", { contrapartida: null, quem_pode: null }), [l("a", "contrapartida", "nao_consta"), l("a", "quem_pode", "nao_consta")]);
    expect(c.pendencias.map(p => p.campo)).toEqual(["quem_pode"]);
    expect(c.pronta).toBe(false);
    expect(() => gravacaoHomologacao(c, [], "t")).toThrow(/pendência/);
  });
  it("ficha publicada recebe só o que estava vazio, sem republicar; valor sem tipo não entra", () => {
    const e = cheia("p", { status_curadoria: "publicado", areas: [], valor_total_reais: null, valor_tipo: null });
    const linhas = [l("p", "areas", "proposto", ["Agronomia"]), l("p", "objetivo", "proposto", "Trocar"), l("p", "valor_total_reais", "proposto", "5000.00")];
    expect(gravacaoHomologacao(conferirFicha(e, linhas), linhas, "t").edital).toEqual({ areas: ["Agronomia"] });
  });
  it("encerrados e publicados completos ficam fora da fila", () => {
    const f = filaHomologacao([cheia("ok", { status_curadoria: "publicado" }), cheia("velho", { oe_rodada: [{ ordem: 1, abertura: null, prazo_fim: "2020-01-01T00:00:00Z" }], situacao: "encerrado" }), cheia("nova")], []);
    expect(f.prontas.map(c => c.edital.id)).toEqual(["nova"]);
    expect(f.pendentes).toHaveLength(0);
  });
});

describe("Painel de homologação em bloco", () => {
  let root: Root;
  const montar = async (editais: EditalRow[]) => {
    const div = document.createElement("div"); document.body.append(div); root = createRoot(div);
    await act(async () => root.render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><HomologacaoLote editais={editais} bloqueado={false} onAbrir={() => {}} /></QueryClientProvider>));
    await act(async () => { await new Promise(r => setTimeout(r, 20)); });
  };
  const botao = (t: string) => [...document.querySelectorAll("button")].filter(b => b.textContent?.startsWith(t)).pop() as HTMLButtonElement;
  const clicar = async (b: HTMLElement) => act(async () => { b.click(); await new Promise(r => setTimeout(r, 20)); });
  beforeEach(() => { vi.clearAllMocks(); mocks.linhas = []; mocks.erro = null; mocks.escritas = []; mocks.simulando = false; });
  afterEach(async () => { await act(async () => root.unmount()); document.body.innerHTML = ""; });

  it("publica em um só passo as prontas, com confirmação, e deixa a pendente de fora", async () => {
    await montar([cheia("a"), cheia("b"), cheia("c", { objetivo: null })]);
    expect(document.querySelector('[data-testid="homologacao-resumo"]')?.textContent).toContain("2 fichas prontas para homologar · 1 com pendência");
    await clicar(botao("Homologar e publicar (2)"));
    expect(mocks.escritas).toHaveLength(0);
    await clicar(botao("Homologar e publicar"));
    const editais = mocks.escritas.filter(x => x.t === "oe_edital");
    expect(editais).toHaveLength(2);
    expect(editais[0].p).toMatchObject({ status_curadoria: "publicado", verificado_por: "curador" });
  });
  it("preenche só as incompletas, com segunda leitura do que faltou, e para no limite da IA", async () => {
    mocks.invoke.mockResolvedValueOnce({ data: { campos: {}, faltam: ["areas"], documentos: 1, avisos: [] }, error: null }).mockResolvedValue({ data: { campos: {}, faltam: [], documentos: 1, avisos: [] }, error: null });
    await montar([cheia("a"), cheia("b", { areas: [] }), cheia("c", { objetivo: null })]);
    await clicar(botao("Preencher com IA (2)"));
    expect(mocks.invoke.mock.calls.map(c => [c[1].body.edital_id, c[1].body.etapa])).toEqual([["b", "preencher"], ["b", "preencher"], ["c", "preencher"]]);
  });
  it("em Ver como, nada pode ser preenchido ou publicado; sem a tabela, só avisa", async () => {
    mocks.simulando = true;
    await montar([cheia("a"), cheia("c", { objetivo: null })]);
    expect(botao("Homologar e publicar").disabled && botao("Preencher com IA").disabled).toBe(true);
    await act(async () => root.unmount()); document.body.innerHTML = "";
    mocks.simulando = false; mocks.erro = { code: "42P01" };
    await montar([cheia("a")]);
    expect(document.body.textContent).toContain("ainda não foi ativado");
  });
});
