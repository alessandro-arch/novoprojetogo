import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import dados from "./fixtures/fila-lote-2026-12-25.json";
import { FILTROS_PADRAO, filtrarCuradoria, ehVigente, type EditalRow } from "@/pages/editais/CuradoriaPage";
import { acompanhamentoConfirmado, validarAcaoAcompanhamento } from "@/lib/operon-curadoria-state";
import type { LinhaFicha } from "@/lib/operon-ficha-propostas";
import {
  analisarEdital, divergenciaDeFontes, filaDoLote, marcacoesDoLote, NA_FILA, paresDuplicados, payloadArquivamento, payloadPublicacao, ressalvasDoLote, semelhancaTitulos,
} from "@/lib/operon-curadoria-lote";
import { abrangenciaNormalizada, cortado } from "@/lib/operon-ficha-propostas";
import CuradoriaLote from "@/components/operon/CuradoriaLote";
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// Cópia dos editais não descartados e das propostas dos 36 rascunhos reais, consultada em 25/12/2026. Nenhum teste acessa o banco.
const AGORA = new Date("2026-12-25T09:00:00Z").getTime();
const mocks = vi.hoisted(() => ({ writes: [] as { table: string; payload: Record<string, unknown>; filtros: Record<string, unknown> }[], toast: vi.fn(), invoke: vi.fn(), tabelas: {} as Record<string, { edital_id: string }[]>, simulando: false }));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: "curador1" } }) }));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: mocks.toast }) }));
vi.mock("@/lib/view-as", async (orig) => ({ ...(await orig<Record<string, unknown>>()), useModoVisualizacao: () => mocks.simulando }));
vi.mock("@/integrations/supabase/client", () => {
  const consulta = (table: string) => {
    const st = { upd: null as Record<string, unknown> | null, filtros: {} as Record<string, unknown> };
    const b: Record<string, unknown> = {};
    const mesmo = () => b;
    Object.assign(b, {
      select: mesmo, order: mesmo, limit: mesmo, range: mesmo, maybeSingle: mesmo,
      in: (c: string, v: unknown) => { st.filtros[c] = v; return b; }, eq: (c: string, v: unknown) => { st.filtros[c] = v; return b; },
      update: (p: Record<string, unknown>) => { st.upd = p; return b; },
      then: (ok: (r: unknown) => unknown) => {
        if (st.upd) { mocks.writes.push({ table, payload: st.upd, filtros: st.filtros }); return ok({ data: [{ id: st.filtros.id }], error: null }); }
        const ids = st.filtros.edital_id as string[] | undefined;
        return ok({ data: (mocks.tabelas[table] ?? []).filter(r => !ids || ids.includes(r.edital_id)), error: null });
      },
    });
    return b;
  };
  return { supabase: { from: consulta, rpc: async () => ({ data: true, error: null }), functions: { invoke: mocks.invoke } } };
});

const editais = (dados.editais as unknown as EditalRow[]).map(e => ({ ...e, oe_rodada: (dados.rodadas as unknown as { edital_id: string; ordem: number; abertura: string | null; prazo_fim: string | null }[]).filter(r => r.edital_id === e.id) })) as EditalRow[];
const linhas: Record<string, LinhaFicha[]> = {};
for (const l of dados.extracoes as unknown as LinhaFicha[]) (linhas[l.edital_id] ??= []).push(l);
const fila = (decisoes = {}) => filaDoLote(editais, linhas, decisoes, AGORA);
const achar = (slug: string, trecho: string) => editais.find(e => e.oe_fonte?.slug === slug && NA_FILA.includes(e.status_curadoria) && (e.numero === trecho || e.titulo.includes(trecho)))!;
const analise = (f: ReturnType<typeof fila>, e: EditalRow) => f.analises.find(a => a.edital.id === e.id)!;

describe("Curadoria em bloco: regras com os 36 rascunhos reais", () => {
  it("lote aceito: 25 pendentes e cinco em acompanhamento persistem com dados recarregados, sem mudar as fichas", () => {
    const publicados = new Set(fila().grupos.abertos.filter(a => a.edital.oe_fonte?.slug === "finep" || a.edital.oe_fonte?.slug === "cnpq").map(a => a.edital.id));
    expect(publicados.size).toBe(5);
    const aposLote = editais.map(e => ({ ...e, status_curadoria: publicados.has(e.id) ? "publicado" : e.oe_fonte?.slug === "confap" && e.numero === "52" ? "descartado" : e.status_curadoria }));
    const original = JSON.stringify(aposLote);
    for (const dadosLidos of [aposLote, JSON.parse(original) as EditalRow[]]) {
      const f = filaDoLote(dadosLidos, linhas, {}, AGORA);
      expect(f.analises.filter(a => !acompanhamentoConfirmado(a.edital))).toHaveLength(25);
      const acompanhados = f.grupos.julgamento.filter(a => acompanhamentoConfirmado(a.edital));
      expect(acompanhados.map(a => a.edital.numero).sort()).toEqual(["112", "116", "117", "118", "119"]);
      const lista = filtrarCuradoria(dadosLidos, FILTROS_PADRAO, AGORA);
      expect(lista.filter(e => NA_FILA.includes(e.status_curadoria))).toHaveLength(25);
      expect(lista.some(acompanhamentoConfirmado)).toBe(false);
      expect(filtrarCuradoria(dadosLidos, { ...FILTROS_PADRAO, vigencia: "acompanhamento" }, AGORA)).toHaveLength(5);
      for (const a of acompanhados) {
        expect(a.edital.status_curadoria).toBe("rascunho");
        expect(ehVigente(a.edital, AGORA)).toBe(false);
        expect(() => payloadPublicacao(a, "t", "u")).toThrow(/acompanhamento confirmado/);
        expect(() => payloadArquivamento(a, "t")).toThrow();
        for (const acao of ["publicar", "salvar_publicado", "descartar"] as const) expect(() => validarAcaoAcompanhamento(a.edital, acao)).toThrow();
        expect(() => validarAcaoAcompanhamento(a.edital, "revisao")).not.toThrow();
        expect(acompanhamentoConfirmado({ ...a.edital, id: "outro-confap" })).toBe(false);
        expect(acompanhamentoConfirmado({ ...a.edital, oe_fonte: { slug: "fapes", nome: "FAPES" } })).toBe(false);
      }
    }
    expect(JSON.stringify(aposLote)).toBe(original);
  });

  it("classifica a fila pela situação vigente, e só rascunhos entram", () => {
    const f = fila();
    expect(f.analises).toHaveLength(36);
    expect(f.analises.every(a => NA_FILA.includes(a.edital.status_curadoria))).toBe(true);
    expect(Object.fromEntries(Object.entries(f.grupos).map(([g, v]) => [g, v.length]))).toEqual({ abertos: 8, julgamento: 11, encerrados: 0, pendencias: 16, complementares: 1 });
    expect(f.grupos.abertos.map(a => a.edital.oe_fonte?.slug).sort()).toEqual(["cnpq", "confap", "fapes", "fapes", "finep", "finep", "finep", "finep"]);
    expect(f.grupos.julgamento.every(a => acompanhamentoConfirmado(a.edital) || (a.edital.oe_fonte?.slug === "fapes" && a.situacao === "em_julgamento"))).toBe(true);
  });

  it("abrangência: a declaração literal \"Todo Brasil\" da Finep carrega como nacional; nada além do declarado é inferido", () => {
    const f = fila();
    const finep = f.grupos.abertos.filter(a => a.edital.oe_fonte?.slug === "finep");
    expect(finep).toHaveLength(4);
    for (const a of finep) {
      expect(a.campos.abrangencia).toBe("nacional");
      expect(a.sintese.find(l => l.chave === "abrangencia")).toMatchObject({ texto: "Nacional", origem: "sugestao" });
      expect(payloadPublicacao(a, "2026-12-25T12:00:00.000Z", "curador1").abrangencia).toBe("nacional");
    }
    // Sem a declaração literal, o mesmo edital volta a ficar com a abrangência a definir.
    const semDeclaracao = analisarEdital(finep[0].edital, linhas[finep[0].edital.id].map(l => l.campo === "abrangencia" ? { ...l, valor: "Brasil", trecho_origem: "Brasil" } : l), AGORA);
    expect(semDeclaracao.campos.abrangencia).toBeUndefined();
    expect(abrangenciaNormalizada("Todo o Brasil")).toBe("nacional");
    for (const v of ["Brasil", "Regiões Norte e Nordeste", "Brasil e exterior"]) expect(abrangenciaNormalizada(v)).toBe(v);
  });

  it("encerrado na fonte com rodada de prazo futuro não é arquivado automaticamente; os que são fonte complementar ficam fora dos lotes", () => {
    const f = fila(), confap = f.analises.filter(a => a.edital.oe_fonte?.slug === "confap" && a.edital.situacao === "encerrado");
    expect(confap).toHaveLength(6);
    const sozinho = confap.filter(a => a.grupo === "pendencias");
    expect(sozinho.map(a => a.edital.numero)).toEqual(["52"]);
    expect(sozinho[0].criticas.some(c => c.tema === "prazo" && /rodada com prazo futuro/.test(c.texto))).toBe(true);
    expect(payloadArquivamento(sozinho[0], "2026-12-25T09:00:00Z")).toEqual({ status_curadoria: "descartado" });
    for (const a of confap.filter(a => a.grupo !== "pendencias")) {
      expect(a.grupo).toBe("julgamento");
      // Nenhuma fonte é descartada nem publicada de novo.
      expect(() => payloadArquivamento(a, "2026-12-25T09:00:00Z")).toThrow(/não pode ser arquivado/);
      expect(() => payloadPublicacao(a, "2026-12-25T09:00:00Z", "curador1")).toThrow(/acompanhamento confirmado/);
    }
  });

  it("aberto sem rodada e com prazo proposto já vencido não é tratado como aberto pronto", () => {
    const a = analise(fila(), achar("capes", "16/2026"));
    expect(a.grupo).toBe("pendencias");
    expect(a.criticas.find(c => c.tema === "prazo")?.texto).toMatch(/05\/06\/2026\) já passou/);
  });

  it.each(fila().analises.map(a => [`${a.edital.oe_fonte?.slug} ${a.edital.numero} ${a.edital.titulo.slice(0, 40)}`, a] as const))("%s: preserva o que já está na ficha e nunca grava valor, datas ou JSON", (_n, a) => {
    for (const [campo, valor] of Object.entries(a.campos)) {
      expect((a.edital as unknown as Record<string, string | null>)[campo] ?? "").toBe("");
      expect(valor).not.toMatch(/^[[{]|superado|sucessora_id/);
      expect(cortado(valor)).toBe(false);
    }
    for (const [campo, valor] of Object.entries(a.substituicoes)) {
      expect(cortado((a.edital as unknown as Record<string, string | null>)[campo])).toBe(true);
      expect(a.edital.status_curadoria).toBe("rascunho");
      expect(a.edital.verificado_em ?? null).toBeNull();
      expect(cortado(valor)).toBe(false);
    }
    if (acompanhamentoConfirmado(a.edital) || (a.grupo !== "abertos" && a.grupo !== "julgamento")) return;
    const p = payloadPublicacao(a, "2026-12-25T09:00:00Z", "curador1") as Record<string, unknown>;
    expect(p).toMatchObject({ status_curadoria: "publicado", verificado_por: "curador1" });
    expect(Object.keys(p).filter(k => k.startsWith("valor_") || /rodada|prazo|situacao|areas/.test(k))).toEqual([]);
  });

  it("texto cortado do coletor é trocado pela proposta completa, com exceção do curador virando ressalva", () => {
    const a = analise(fila(), achar("fapes", "26/2026"));
    expect(a.grupo).toBe("julgamento");
    expect(a.substituicoes.quem_pode).toBeTruthy();
    expect((payloadPublicacao(a, "t", "u") as Record<string, unknown>).quem_pode).toBe(a.substituicoes.quem_pode);
    expect(ressalvasDoLote(a)).toEqual([]);
    const mantendo = payloadPublicacao(a, "t", "u", ["quem_pode"]) as Record<string, unknown>;
    expect("quem_pode" in mantendo).toBe(false);
    expect(ressalvasDoLote(a, ["quem_pode"]).join(" ")).toMatch(/Público elegível: o texto cortado/);
    expect(marcacoesDoLote(a, ["quem_pode"]).some(m => m.campo === "quem_pode")).toBe(false);
    expect(marcacoesDoLote(a).find(m => m.campo === "quem_pode")?.status).toBe("aprovado");
  });

  it("prazo é comparado no fuso correto: mesmo instante em UTC não é divergência, data realmente diferente é", () => {
    const e = achar("confap", "121");
    const a = analise(fila(), e);
    expect(e.oe_rodada?.[0].prazo_fim).toMatch(/^2027-04-14T02:59/);
    expect(a.criticas.filter(c => c.tema === "prazo")).toEqual([]);
    const outra = linhas[e.id].map(l => l.campo === "prazo_submissao" ? { ...l, valor: "2027-04-20" } : l);
    expect(analisarEdital(e, outra, AGORA).criticas.some(c => c.tema === "prazo" && /diverge/.test(c.texto))).toBe(true);
    expect(analisarEdital(achar("capes", "22/2026"), linhas[achar("capes", "22/2026").id], AGORA).criticas.filter(c => c.tema === "prazo")).toEqual([]);
  });

  it("fluxo contínuo comprovado na proposta de prazo dispensa datas sem inventar nenhuma", () => {
    const e = { ...achar("finep", "FINEP-1057230"), oe_rodada: [] } as EditalRow;
    const base = linhas[e.id].map(l => l.campo === "prazo_submissao" ? { ...l, valor: "Fluxo contínuo", trecho_origem: "As propostas serão recebidas em fluxo contínuo." } : l);
    const a = analisarEdital(e, base, AGORA);
    expect(a.criticas.filter(c => c.tema === "prazo")).toEqual([]);
    expect(a.ressalvas.join(" ")).not.toMatch(/sem datas/);
    expect(a.sintese.find(s => s.chave === "prazo")?.texto).toMatch(/^Fluxo contínuo, conforme o edital/);
  });

  it("lacunas não bloqueiam e não inventam valor, data ou contrapartida", () => {
    const a = analise(fila(), achar("finep", "FINEP-1057230"));
    expect(a.grupo).toBe("abertos");
    const s = Object.fromEntries(a.sintese.map(x => [x.chave, x]));
    expect(s.recursos).toMatchObject({ origem: "lacuna" });
    expect(s.recursos.texto).toMatch(/Nenhum valor é presumido/);
    expect(s.valor.texto).toMatch(/Valor não informado/);
    expect(s.prazo.texto).toBe("Inscrições até 14/01/2027");
    // Fluxo contínuo mencionado na proposta vigente é reconhecido sem apagar a data registrada.
    expect(analise(fila(), achar("finep", "FINEP-1060720")).sintese.find(x => x.chave === "prazo")?.texto).toBe("Fluxo contínuo, com inscrições até 30/04/2027");
    const p = payloadPublicacao(a, "t", "u") as Record<string, unknown>;
    expect("recursos" in p).toBe(false);
  });

  it("proposta superada ou em JSON nunca preenche a ficha", () => {
    const e = achar("finep", "FINEP-1057230"), base = linhas[e.id];
    const original = analisarEdital(e, base, AGORA).campos.quem_pode;
    const superada = { ...base.find(l => l.campo === "quem_pode")!, id: "superada-1", created_at: "2026-12-25T08:59:00Z", valor: JSON.stringify({ conteudo: "TEXTO SUPERADO", superado: true, sucessora_id: base.find(l => l.campo === "quem_pode")!.id }) };
    const a = analisarEdital(e, [superada, ...base], AGORA);
    expect(a.campos.quem_pode).toBe(original);
    expect(JSON.stringify(a.sintese)).not.toMatch(/TEXTO SUPERADO|sucessora_id/);
  });

  it("pares FAPES × CONFAP viram oportunidade única: uma ficha publicável, a outra fonte complementar, nada publicado duas vezes nem descartado", () => {
    const pares = paresDuplicados(editais);
    expect(pares.map(p => p.confap.numero).sort()).toEqual(["112", "116", "117", "118", "119", "49"]);
    expect(semelhancaTitulos("CHAMADA CONFAP BRASIL–ILLINOIS 2026", "Chamada do CONFAP para apoio complementar à MSCA (Intercâmbio de Pessoal) 2027")).toBeLessThan(0.5);
    const f = fila(), bio = pares.find(p => p.confap.numero === "117")!, ramp = pares.find(p => p.confap.numero === "112")!, azul = pares.find(p => p.confap.numero === "118")!;
    // Padrão: a ficha da FAPES (diretriz do ES) é a principal e a da CONFAP (chamada transnacional) fica vinculada.
    for (const p of pares) {
      const c = analise(f, p.confap);
      expect(c.grupo).toBe(acompanhamentoConfirmado(c.edital) ? "julgamento" : "complementares");
      expect(c.vinculos).toEqual([{ chave: p.chave, papel: "complementar", outro: p.fapes }]);
      expect(c.criticas.some(x => x.tema === "duplicidade")).toBe(false);
      if (NA_FILA.includes(p.fapes.status_curadoria)) {
        const a = analise(f, p.fapes);
        expect(a.vinculos).toEqual([{ chave: p.chave, papel: "principal", outro: p.confap }]);
        expect(a.criticas.some(x => x.tema === "duplicidade")).toBe(false);
        expect(a.notas.join(" ")).toMatch(/Chamada transnacional \(CONFAP nº \d+\) permanece vinculada como fonte complementar, sem publicação separada e sem descarte/);
      }
    }
    expect(f.grupos.complementares).toHaveLength(1);
    // A ficha principal preserva os próprios requisitos e não recebe datas da outra fonte.
    const a = analise(f, azul.fapes), p = payloadPublicacao(a, "t", "u") as Record<string, unknown>;
    expect(a.grupo).toBe("abertos");
    expect(p.quem_pode).toMatch(/Espírito Santo|FAPES|Chamada Transnacional/);
    expect(Object.keys(p).some(k => /rodada|prazo/.test(k))).toBe(false);
    // Divergência entre as fontes não bloqueia, mas exige aceite.
    expect(ressalvasDoLote(a).join(" ")).toMatch(/As fontes divergem: esta ficha consta como "aberto".*CONFAP nº 118\) registra "encerrado" na fonte/);
    expect(ressalvasDoLote(analise(f, bio.fapes)).join(" ")).toMatch(/"em julgamento", sem prazo registrado.*CONFAP nº 117/);
    expect(divergenciaDeFontes(azul.fapes, { ...azul.confap, situacao: "aberto" }, AGORA)).toBeNull();
    // Equivalente já publicado: o rascunho da outra fonte é sempre complementar, mesmo que o curador tente invertê-lo.
    expect(ramp.fapes.status_curadoria).toBe("publicado");
    expect(analise(fila({ [ramp.chave]: ramp.confap.id }), ramp.confap).grupo).toBe("julgamento");

    // Ajuste do curador: ficha principal passa a ser a da CONFAP; a da FAPES vira complementar.
    const invertido = fila({ [bio.chave]: bio.confap.id });
    expect(analise(invertido, bio.fapes).grupo).toBe("complementares");
    expect(() => payloadPublicacao(analise(invertido, bio.fapes), "t", "u")).toThrow();
    expect(analise(invertido, bio.confap).vinculos[0].papel).toBe("principal");
    // Oportunidades distintas: cada registro volta a ser avaliado sozinho.
    const distintos = fila({ [bio.chave]: "distintos" });
    expect(analise(distintos, bio.fapes).vinculos).toEqual([]);
    expect(analise(distintos, bio.confap).grupo).toBe("julgamento");
  });

  it("aberto sem datas e sem prazo proposto exige aceite explícito (ressalva), sem data presumida", () => {
    const horizon = paresDuplicados(editais).find(p => p.confap.numero === "49")!;
    const a = analise(fila(), horizon.fapes);
    expect(a.grupo).toBe("abertos");
    expect(ressalvasDoLote(a).join(" ")).toMatch(/sem datas de inscrição/);
    expect(a.sintese.find(s => s.chave === "prazo")?.texto).toMatch(/Prazo ainda não divulgado/);
    expect(a.notas.join(" ")).toMatch(/CONFAP nº 49\) registra rodada até \d{2}\/\d{2}\/\d{4}\. A data não é copiada/);
  });
});

describe("Curadoria em bloco: tela com escritas interceptadas", () => {
  let host: HTMLDivElement, root: Root;
  const abrir = vi.fn();
  const esperar = async () => { for (let i = 0; i < 6; i++) await act(async () => { await new Promise(r => setTimeout(r, 0)); }); };
  const botao = (texto: RegExp) => [...document.body.querySelectorAll("button")].find(b => texto.test(b.textContent ?? ""))!;
  const clicar = async (el: Element) => { await act(async () => { (el as HTMLElement).click(); }); await esperar(); };
  // As abas do Radix trocam no mousedown, não no click.
  const aba = async (nome: RegExp) => { const t = [...host.querySelectorAll('[role="tab"]')].find(x => nome.test(x.textContent ?? ""))!; await act(async () => { t.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, button: 0 })); }); await esperar(); };
  const montar = async (bloqueado = false) => {
    await act(async () => { root.render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><CuradoriaLote editais={editais} bloqueado={bloqueado} onAbrir={abrir} /></QueryClientProvider>); });
    await esperar();
  };
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(AGORA);
    mocks.writes.length = 0; mocks.simulando = false; mocks.toast.mockClear(); abrir.mockClear();
    mocks.tabelas = { oe_extracao: dados.extracoes as never, oe_documento: dados.documentos as never };
    host = document.createElement("div"); document.body.appendChild(host); root = createRoot(host);
  });
  afterEach(() => { act(() => root.unmount()); host.remove(); vi.useRealTimers(); });


  it("selecionar todos no acompanhamento exclui os cinco CONFAP da publicação, mesmo após remontar", async () => {
    await montar();
    await aba(/Acompanhamento de resultados/);
    for (const e of editais.filter(acompanhamentoConfirmado)) {
      const checkbox = host.querySelector(`[data-testid="lote-item-${e.id}"] button[role="checkbox"]`) as HTMLButtonElement;
      expect(checkbox.disabled).toBe(true);
    }
    await clicar(host.querySelector("#todos-julgamento")!);
    await clicar(botao(/Revisar lote \(6\)/));
    expect(document.body.querySelectorAll('[data-testid^="sintese-"]')).toHaveLength(6);
    for (const e of editais.filter(acompanhamentoConfirmado)) expect(document.body.querySelector(`[data-testid="sintese-${e.id}"]`)).toBeNull();
    expect(mocks.writes).toEqual([]);
  });

  it("abre com os quatro grupos e as duplicidades, sem gravar nada", async () => {
    await montar();
    const abas = [...host.querySelectorAll('[role="tab"]')].map(t => t.textContent?.replace(/\s+/g, " ").trim());
    expect(abas).toEqual(["Abertos prontos 8", "Acompanhamento de resultados 11", "Encerrados 0", "Pendências críticas 16", "Oportunidades únicas 6", "Próximo lote (prévia) 11"]);
    expect(host.querySelector('[data-testid="lote-resumo"]')?.textContent).toMatch(/Novas oportunidades: 8 prontas e 16 com pendência\. Acompanhamento de resultados: 11, fora da fila de novas oportunidades\. Fontes complementares de oportunidades únicas: 1, sem publicação separada\./);
    expect(host.textContent).toMatch(/31 oportunidades restantes na fila de curadoria/);
    expect(mocks.writes).toEqual([]);
  });

  it("revisa e publica o lote de abertos só após a confirmação final, sem tocar em valores", async () => {
    await montar();
    await clicar(host.querySelector("#todos-abertos")!);
    // Primeiro lote: os cinco sem ressalva. Os três com ressalva (CONFAP 121 e as duas oportunidades únicas da FAPES) ficam fora por exceção do curador.
    for (const e of [achar("confap", "121"), achar("fapes", "ECONOMIA AZUL"), achar("fapes", "HORIZON EUROPE")])
      await clicar(host.querySelector(`[data-testid="lote-item-${e.id}"] button[role="checkbox"]`)!);
    await clicar(botao(/Revisar lote \(5\)/));
    expect(document.body.textContent).toMatch(/Síntese do lote: 5 editais/);
    expect(document.body.querySelectorAll('[data-testid^="sintese-"]')).toHaveLength(5);
    expect(document.body.textContent).not.toMatch(/sucessora_id|"superado"/);
    expect(mocks.writes).toEqual([]);
    await clicar(botao(/^Publicar 5 editais$/));
    expect(mocks.writes).toEqual([]);
    await clicar(botao(/^Publicar agora$/));
    // Publicar em bloco só altera a ficha e marca propostas: não cria evento, envio nem chama serviço de notificação.
    expect([...new Set(mocks.writes.map(w => w.table))].sort()).toEqual(["oe_edital", "oe_extracao"]);
    expect(mocks.invoke).not.toHaveBeenCalled();
    const editaisGravados = mocks.writes.filter(w => w.table === "oe_edital");
    expect(editaisGravados).toHaveLength(5);
    for (const w of editaisGravados) {
      expect(w.payload).toMatchObject({ status_curadoria: "publicado", verificado_por: "curador1" });
      expect(Object.keys(w.payload).some(k => k.startsWith("valor_"))).toBe(false);
      expect(w.filtros.status_curadoria).toEqual(NA_FILA);
    }
    for (const w of mocks.writes.filter(w => w.table === "oe_extracao")) { expect(["aprovado", "editado"]).toContain(w.payload.status); expect(w.filtros.status).toBe("pendente"); }
    expect(new Set(mocks.writes.map(w => w.table))).toEqual(new Set(["oe_edital", "oe_extracao"]));
    expect(host.textContent).toMatch(/Resumo do último lote: 5 publicados/);
  });

  it("ficha com ressalva só é publicada com o aceite explícito", async () => {
    await montar();
    await clicar(host.querySelector(`[data-testid="lote-item-${achar("confap", "121").id}"] button[role="checkbox"]`)!);
    await clicar(botao(/Revisar lote \(1\)/));
    expect(botao(/^Publicar 1 edital$/).disabled).toBe(true);
    await clicar(document.body.querySelector('[id^="aceite-"]')!);
    expect(botao(/^Publicar 1 edital$/).disabled).toBe(false);
    expect(mocks.writes).toEqual([]);
  });

  it("pendências não têm publicação em bloco; o arquivamento pede confirmação e não exclui", async () => {
    await montar();
    await aba(/Pendências/);
    expect(botao(/Revisar lote/)).toBeUndefined();
    const item = host.querySelector(`[data-testid="lote-item-${achar("confap", "52").id}"]`)!;
    await clicar(item.querySelector('button[role="checkbox"]')!);
    await clicar(botao(/Arquivar selecionados \(1\)/));
    expect(document.body.textContent).toMatch(/Nenhum registro ou documento é excluído/);
    expect(mocks.writes).toEqual([]);
    await clicar(botao(/^Arquivar agora$/));
    expect(mocks.writes).toEqual([{ table: "oe_edital", payload: { status_curadoria: "descartado" }, filtros: { id: achar("confap", "52").id, status_curadoria: NA_FILA } }]);
  });

  it("oportunidade única mostra as duas fontes, permite trocar a ficha principal e não grava nada", async () => {
    await montar();
    await aba(/Oportunidades únicas/);
    const bio = paresDuplicados(editais).find(p => p.confap.numero === "117")!;
    const par = host.querySelector(`[data-testid="par-${bio.chave}"]`)!;
    expect(par.textContent).toMatch(/Oportunidade única/);
    expect(par.textContent).toMatch(/Padrão: ficha principal da FAPES/);
    expect(par.textContent).toMatch(/Diretriz do ES/);
    expect(par.textContent).toMatch(/Chamada transnacional/);
    expect(par.textContent).toMatch(/Fonte complementar: sem publicação separada, sem descarte/);
    expect(par.textContent).toMatch(/Requisitos específicos desta fonte/);
    expect(par.textContent).toMatch(/10 documentos preservados/);
    expect(par.textContent).toMatch(/4 documentos preservados/);
    const abas = () => [...host.querySelectorAll('[role="tab"]')].map(t => t.textContent?.replace(/\s+/g, " ").trim());
    await clicar(par.querySelector(`[id="${bio.chave}-${bio.confap.id}"]`)!);
    expect(par.textContent).toMatch(/Ajustado nesta sessão/);
    expect(abas()).toContain("Acompanhamento de resultados 10");
    expect(abas()).toContain("Pendências críticas 16");
    await clicar(botao(/^Voltar ao padrão$/));
    expect(abas()).toContain("Acompanhamento de resultados 11");
    expect(abas()).toContain("Pendências críticas 16");
    expect(mocks.writes).toEqual([]);
  });

  it("a síntese da ficha principal mantém visíveis a diretriz do ES e a chamada transnacional, e pede aceite da divergência", async () => {
    await montar();
    const azul = achar("fapes", "ECONOMIA AZUL");
    const item = host.querySelector(`[data-testid="lote-item-${azul.id}"]`)!;
    expect(item.textContent).toMatch(/Oportunidade única FAPES × CONFAP/);
    await clicar(item.querySelector('button[role="checkbox"]')!);
    await clicar(botao(/Revisar lote \(1\)/));
    const fontes = document.body.querySelector(`[data-testid="fontes-${azul.id}"]`)!;
    expect(fontes.textContent).toMatch(/Diretriz do ES \(FAPES.*: esta ficha, que será a publicada/);
    expect(fontes.textContent).toMatch(/Chamada transnacional \(CONFAP nº 118\).*Continua vinculada como fonte complementar, sem publicação separada e sem descarte/);
    expect(botao(/^Publicar 1 edital$/).disabled).toBe(true);
    await clicar(document.body.querySelector(`[id="aceite-${azul.id}"]`)!);
    await clicar(botao(/^Publicar 1 edital$/));
    await clicar(botao(/^Publicar agora$/));
    // Só a ficha principal é gravada: a fonte complementar não é publicada, arquivada nem alterada.
    expect(mocks.writes.filter(w => w.table === "oe_edital").map(w => w.filtros.id)).toEqual([azul.id]);
    expect(mocks.invoke).not.toHaveBeenCalled();
  });

  it("acompanhamento de resultados fica separado das novas oportunidades e é publicado como em julgamento", async () => {
    await montar();
    expect([...host.querySelectorAll('[data-testid^="lote-item-"]')].every(li => !/Acompanhamento de resultado/.test(li.textContent ?? ""))).toBe(true);
    await aba(/Acompanhamento de resultados/);
    expect(host.textContent).toMatch(/ficam fora da fila de novas oportunidades/);
    expect(host.querySelectorAll('[data-testid^="lote-item-"]')).toHaveLength(11);
    await clicar(host.querySelector(`[data-testid="lote-item-${achar("fapes", "26/2026").id}"] button[role="checkbox"]`)!);
    await clicar(botao(/Revisar lote \(1\)/));
    await clicar(botao(/^Publicar 1 edital$/));
    expect(document.body.textContent).toMatch(/aparecer no portal como em julgamento, para acompanhamento do resultado, e não como oportunidades abertas/);
    expect(mocks.writes).toEqual([]);
  });

  it("em Ver como ou com ficha aberta alterada, o lote fica somente leitura", async () => {
    mocks.simulando = true;
    await montar();
    await clicar(host.querySelector("#todos-abertos")!);
    expect(botao(/Revisar lote \(8\)/).disabled).toBe(true);
    expect(host.textContent).toMatch(/somente leitura/);
  });
});
