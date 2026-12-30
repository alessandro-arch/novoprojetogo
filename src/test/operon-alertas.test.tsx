import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import AlertasPage from "@/pages/editais/AlertasPage";
import type { EditalPublicado, EventoPublicado } from "@/lib/operon-portal";

const dados = vi.hoisted(() => ({ seguidos: [] as string[], eventos: vi.fn() }));
const editais: EditalPublicado[] = [
  { id: "e1", fonte_id: "f1", numero: "01", ano: 2026, titulo: "Chamada Um", categoria: null, situacao: "aberto", status_curadoria: "publicado", url_oficial: null, visto_ultima_vez_em: null, objetivo: null, recursos: null, quem_pode: null, requisitos_ies: null, restricao_ies: null, contrapartida: null, areas: [], verificado_em: null, tipo: null, oe_rodada: [] },
  { id: "e2", fonte_id: "f1", numero: "02", ano: 2026, titulo: "Chamada Dois", categoria: null, situacao: "aberto", status_curadoria: "publicado", url_oficial: null, visto_ultima_vez_em: null, objetivo: null, recursos: null, quem_pode: null, requisitos_ies: null, restricao_ies: null, contrapartida: null, areas: [], verificado_em: null, tipo: null, oe_rodada: [] },
];

vi.mock("@/components/operon/usePortalOperon", () => ({
  usePortalOperon: () => ({
    user: { id: "usuario", email: "pessoa@example.org" },
    lista: { data: editais, isLoading: false, isError: false, refetch: vi.fn() },
    seguidos: { data: dados.seguidos.map(edital_id => ({ edital_id, user_id: "usuario", canal_email: true, canal_telegram: false })), isLoading: false, isError: false, refetch: vi.fn() },
    seguidosIds: new Set(dados.seguidos),
  }),
}));
vi.mock("@/lib/operon-portal", async original => ({
  ...await original<typeof import("@/lib/operon-portal")>(),
  carregarEventosPublicados: dados.eventos,
}));
vi.mock("@/components/operon/TelegramAlertas", () => ({ default: () => null }));
vi.mock("@/components/operon/SeguirEditalButton", () => ({ SeguirEditalCompacto: () => null }));

let root: Root | undefined;
let el: HTMLDivElement;
let qc: QueryClient;
const abrir = async () => {
  qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  el = document.createElement("div"); document.body.append(el); root = createRoot(el);
  await act(async () => root?.render(<MemoryRouter><QueryClientProvider client={qc}><AlertasPage /></QueryClientProvider></MemoryRouter>));
};
const secao = () => {
  const section = el.querySelector<HTMLElement>('section[aria-labelledby="atualizacoes-titulo"]');
  if (!section) throw new Error("Seção de atualizações não encontrada");
  return section;
};
const aguardar = async (texto: string) => {
  for (let i = 0; i < 50 && !el.textContent?.includes(texto); i++) await act(async () => { await new Promise(resolve => setTimeout(resolve, 10)); });
  expect(el.textContent).toContain(texto);
};
afterEach(async () => {
  await act(async () => root?.unmount());
  qc?.clear(); el?.remove(); document.body.innerHTML = "";
  dados.seguidos = []; dados.eventos.mockReset();
});

describe("Atualizações dos editais seguidos", () => {
  it("carrega somente os seguidos, ordena, limita a 20 e apresenta tipo, data, trecho e link", async () => {
    dados.seguidos = ["e2", "e1"];
    const eventos: EventoPublicado[] = Array.from({ length: 22 }, (_, i) => ({
      id: `ev-${i}`, edital_id: i % 2 ? "e1" : "e2", tipo: i === 21 ? "prazo_alterado" : "retificacao",
      ocorrido_em: new Date(Date.UTC(2026, 0, i + 1)).toISOString(), liberado: true, origem: null,
      valor_anterior: null, valor_novo: i === 21 ? "Novo prazo: 30/04/2026" : null,
    }));
    dados.eventos.mockResolvedValue([eventos[0], eventos[21], ...eventos.slice(1, 21)]);
    await abrir();

    await aguardar("Novo prazo: 30/04/2026");
    expect(dados.eventos).toHaveBeenCalledWith(undefined, ["e1", "e2"]);
    expect(secao().textContent).toContain("Estas são as mesmas atualizações que geram o aviso por e-mail.");
    const itens = Array.from(secao().querySelectorAll("li"));
    expect(itens).toHaveLength(20);
    expect(itens[0].textContent).toContain("Chamada Um");
    expect(itens[0].textContent).toContain("Prazo alterado");
    expect(itens[0].textContent).toContain("22/01/2026");
    expect(itens[1].textContent).toContain("21/01/2026");
    expect(itens[0].querySelector("a")?.getAttribute("href")).toBe("/editais/e1");
    expect(secao().textContent).not.toContain("01/01/2026");
    expect(secao().textContent).not.toContain("02/01/2026");
  });

  it("não consulta eventos e explica o estado vazio quando nenhum edital é seguido", async () => {
    await abrir();
    await aguardar("Você ainda não segue nenhum edital, então não há atualizações para mostrar.");
    expect(dados.eventos).not.toHaveBeenCalled();
  });

  it("mostra mensagem curta quando os editais seguidos ainda não têm atualizações", async () => {
    dados.seguidos = ["e1"];
    dados.eventos.mockResolvedValue([]);
    await abrir();
    await aguardar("Nenhuma atualização publicada nos editais que você segue.");
    expect(dados.eventos).toHaveBeenCalledWith(undefined, ["e1"]);
  });
});
