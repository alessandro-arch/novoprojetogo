import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import dados from "./fixtures/proximo-lote-2026-12-25.json";
import { type EditalRow } from "@/pages/editais/CuradoriaPage";
import { acompanhamentoConfirmado } from "@/lib/operon-curadoria-state";
import type { LinhaFicha } from "@/lib/operon-ficha-propostas";
import { filaDoLote, NA_FILA, payloadPublicacao, podePublicarEmLote } from "@/lib/operon-curadoria-lote";
import {
  alteracoesPrevistas, avaliarItem, DOSSIE, EXCECOES_REGISTRADAS, montarProximoLote, propostaLegivel, simularAceite,
  type CienciasLote, type DecisoesLote, type DocLote, type RodadaLote,
} from "@/lib/operon-proximo-lote";
import { gravacaoOperon, hostDePrevia } from "@/lib/operon-previa-isolada";
import { RPCS_LEITURA } from "@/lib/view-as-guard";
import CuradoriaLote from "@/components/operon/CuradoriaLote";
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// Cópia somente leitura consultada em 25/12/2026, 10:26 UTC: 30 rascunhos (25 pendências + 5 CONFAP em acompanhamento), 20 publicados
// e os arquivados CONFAP 107 e 52 como casos negativos. Nenhum teste acessa o banco.
const AGORA = new Date("2026-12-25T10:30:00Z").getTime();
const mocks = vi.hoisted(() => ({ writes: [] as unknown[], invoke: vi.fn(), tabelas: {} as Record<string, { edital_id: string }[]> }));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: "curador1" } }) }));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock("@/integrations/supabase/client", () => {
  const consulta = (table: string) => {
    const st = { escrita: null as unknown, filtros: {} as Record<string, unknown> };
    const b: Record<string, unknown> = {};
    const mesmo = () => b;
    const escrever = (p: unknown) => { st.escrita = { table, p }; return b; };
    Object.assign(b, {
      select: mesmo, order: mesmo, limit: mesmo, range: mesmo, eq: mesmo, in: (c: string, v: unknown) => { st.filtros[c] = v; return b; },
      update: escrever, insert: escrever, upsert: escrever, delete: () => escrever(null),
      then: (ok: (r: unknown) => unknown) => {
        if (st.escrita) { mocks.writes.push(st.escrita); return ok({ data: [], error: null }); }
        const ids = st.filtros.edital_id as string[] | undefined;
        return ok({ data: (mocks.tabelas[table] ?? []).filter(r => !ids || ids.includes(r.edital_id)), error: null });
      },
    });
    return b;
  };
  return { supabase: { from: consulta, rpc: async (...a: unknown[]) => { mocks.writes.push(a); return { data: null, error: null }; }, functions: { invoke: mocks.invoke } } };
});

const rodadas = dados.rodadas as unknown as RodadaLote[];
const docs = dados.documentos as unknown as DocLote[];
const editais = (dados.editais as unknown as EditalRow[]).map(e => ({ ...e, oe_rodada: rodadas.filter(r => r.edital_id === e.id) })) as EditalRow[];
const linhas: Record<string, LinhaFicha[]> = {};
for (const l of dados.extracoes as unknown as LinhaFicha[]) (linhas[l.edital_id] ??= []).push(l);
const ID = {
  capes29: "07db93f4-a8ea-45bc-a7e3-827b4f373f8e", capes31: "557321e6-2c8c-472b-81c3-38278e65a361", confap121: "3e89a4c4-205c-486c-b7dd-73bd16485081",
  capes5: "7b56f92f-5eab-4f26-8665-472b368c87be", capes16: "c460e747-a42e-4454-84b5-ff116f6a2630", capes17: "d0b62b54-abc2-4255-a68c-671986fef592",
  capes18: "7443f719-6734-47f3-9a99-437a1c03175f", capes21: "74185212-705e-480a-b390-c5a245d471a8", forest: "9bf9ce3b-dc85-4902-ba0d-14026ac93026",
  elas: "939d9c6a-520c-4897-9f2d-3a52cc9889f0", illinois: "f26028a6-07e8-48cb-9bbb-930bc924e86d", confap107: "284bf0e3-05ca-4ec8-8ad7-22e1c95aeaa9",
};
const SETE = [ID.capes5, ID.capes16, ID.capes17, ID.capes18, ID.capes21, ID.forest, ID.elas];
const lote = (eds = editais, rs = rodadas, ds = docs, agora = AGORA) => montarProximoLote(eds, linhas, rs, ds, agora);
const item = (id: string, l = lote()) => l.itens.find(i => i.dossie.id === id)!;
/** Tudo decidido pelo curador, sem deixar nada pendente e com ciência de todas as exceções. */
const tudoDecidido = (l = lote()) => {
  const d: DecisoesLote = {}, c: CienciasLote = {};
  for (const i of l.itens) {
    d[i.dossie.id] = Object.fromEntries(i.pontos.map(p => [p.chave, p.opcoes.find(o => !o.indisponivel && !o.adia)!.valor]));
    c[i.dossie.id] = i.excecoes.map(x => x.chave);
  }
  return { d, c };
};

describe("Próximo lote: cópia dos 25 pendentes, sem banco", () => {
  it("a cópia confere com o banco: 20 publicados, 30 rascunhos, 25 pendências e os cinco CONFAP no acompanhamento", () => {
    const por = (s: string) => editais.filter(e => e.status_curadoria === s);
    expect([por("publicado").length, por("rascunho").length]).toEqual([20, 30]);
    expect(por("descartado").map(e => e.numero).sort()).toEqual(["107", "52"]);
    expect(editais.filter(acompanhamentoConfirmado).map(e => e.numero).sort()).toEqual(["112", "116", "117", "118", "119"]);
    expect(lote().filaAtual).toBe(25);
  });

  it("o dossiê só alcança os onze registros pendentes: nenhum publicado, arquivado ou CONFAP em acompanhamento", () => {
    expect(DOSSIE).toHaveLength(11);
    for (const d of DOSSIE) {
      const e = editais.find(x => x.id === d.id)!;
      expect(NA_FILA.includes(e.status_curadoria) && !acompanhamentoConfirmado(e)).toBe(true);
    }
    expect(DOSSIE.some(d => d.id === ID.confap107)).toBe(false);
    expect(EXCECOES_REGISTRADAS.map(x => x.id)).toEqual([ID.confap107]);
    expect(editais.find(e => e.id === ID.confap107)!.status_curadoria).toBe("descartado");
    expect(lote().itens.every(i => !i.excluido)).toBe(true);
    // Negativo: se um registro do dossiê já estiver publicado ou arquivado, sai do lote e não aceita decisão.
    for (const status of ["publicado", "descartado"]) {
      const l = lote(editais.map(e => e.id === ID.capes29 ? { ...e, status_curadoria: status } : e));
      expect(item(ID.capes29, l).excluido).toMatch(/Fora do lote/);
      const { d, c } = tudoDecidido(l);
      expect(avaliarItem(item(ID.capes29, l), d, c).destino).toBe("fora");
      expect(alteracoesPrevistas(item(ID.capes29, l), d)).toEqual([]);
    }
  });

  it("o texto novo do Hermes em proposta estruturada não é aceito sozinho, nem no lote comum", () => {
    const f = filaDoLote(editais, linhas, {}, AGORA);
    for (const id of [ID.capes29, ID.capes31, ID.confap121]) {
      const l = linhas[id].find(x => x.campo === "quem_pode")!;
      expect(JSON.parse(l.valor!)).toMatchObject({ texto: expect.any(String), participantes: expect.any(Array) });
      const a = f.analises.find(x => x.edital.id === id)!;
      expect(a.campos.quem_pode).toBeUndefined();
      expect(a.substituicoes.quem_pode).toBeUndefined();
      expect(a.marcar.some(m => m.campo === "quem_pode")).toBe(false);
      expect(a.grupo).toBe("pendencias");
      expect(a.criticas.some(c => c.tema === "elegibilidade" && /Proposta estruturada por participante/.test(c.texto))).toBe(true);
      expect(podePublicarEmLote(a)).toBe(false);
      expect(() => payloadPublicacao(a, "t", "u")).toThrow();
    }
    // Negativo: a regra não se estende a propostas em texto simples nem cria texto onde só há participantes.
    const elas = f.analises.find(x => x.edital.id === ID.elas)!;
    expect(elas.campos.quem_pode).toMatch(/^A mulher que apresentar a proposta/);
    expect(elas.criticas.some(c => /estruturada/.test(c.texto))).toBe(false);
    expect(propostaLegivel(linhas[ID.capes5].find(x => x.campo === "quem_pode"))).toMatchObject({ texto: null, estruturada: true });
    expect(Object.fromEntries(Object.entries(f.grupos).map(([g, v]) => [g, v.length]))).toEqual({ abertos: 2, julgamento: 14, encerrados: 0, pendencias: 13, complementares: 1 });
  });

  it("a proposta aparece como texto, participantes e papéis, nunca como JSON", () => {
    const p = propostaLegivel(linhas[ID.capes31].find(x => x.campo === "quem_pode"))!;
    expect(p.participantes).toHaveLength(9);
    expect(p.participantes.map(x => x.titulo)).toContain("IES, Executora, Privada com fins lucrativos");
    expect(p.participantes.find(x => x.titulo === "IES, Executora, Privada com fins lucrativos")).toMatchObject({ estado: "Proibido", restritivo: true });
    expect(p.participantes.find(x => x.titulo === "Pesquisador, Proponente")).toMatchObject({ estado: "Permitido", forma: "Participação condicionada" });
    for (const i of lote().itens) for (const pt of i.pontos) {
      const visivel = [pt.atual, pt.hermesExibicao, pt.hermes?.observacao, pt.hermes?.complemento, ...(pt.hermes?.participantes ?? []).flatMap(x => [x.titulo, x.estado, x.forma, x.condicao, x.descricao])].filter(Boolean).join(" ");
      if (pt.campo !== "quem_pode" || i.dossie.id !== ID.illinois) expect(visivel).not.toMatch(/[{}]|tipo_participante|"valor"/);
    }
    const ill = item(ID.illinois).pontos.find(x => x.chave === "resumo_tldr")!;
    expect(ill.hermesExibicao).toMatch(/^Chamada conjunta CONFAP-Brasillinois 2026/);
    expect(ill.hermes?.anterior).toMatch(/^Público elegível: From the Brazilian side/);
  });

  it("três candidatos: divergências ficam pendentes, o texto do Hermes com contradição não pode ser escolhido e a correção vem com evidência", () => {
    const l = lote();
    for (const id of [ID.capes29, ID.capes31, ID.confap121]) {
      const qp = item(id, l).pontos.find(p => p.chave === "quem_pode")!;
      expect(qp.conflitos.length).toBeGreaterThan(0);
      expect(qp.opcoes.find(o => o.valor === "hermes")!.indisponivel).toBeTruthy();
      expect(qp.corrigida).toBeTruthy();
      expect(qp.evidencias.every(e => /^https:\/\//.test(e.url) && e.trecho.length > 20 && e.local)).toBe(true);
      // Escolher a opção indisponível não conta como decisão.
      expect(avaliarItem(item(id, l), { [id]: { quem_pode: "hermes" } }).faltas.join(" ")).toMatch(/Público elegível: sem decisão/);
    }
    expect(item(ID.capes29, l).pontos.find(p => p.chave === "quem_pode")!.corrigida).toMatch(/não atribui à instituição de vínculo o papel de executora/);
    expect(item(ID.capes31, l).pontos.find(p => p.chave === "quem_pode")!.corrigida).toMatch(/inscrita na CAPES pelo coordenador brasileiro.*a exigência de nota 4 é da instituição principal/s);
    expect(item(ID.confap121, l).pontos.find(p => p.chave === "quem_pode")!.corrigida).toMatch(/parceiras associadas e não podem coordenar.*suas regras locais não constam/s);
    // Abrangência: escolha explícita, com a diferença explicada; a ficha não muda sem decisão.
    const ab = item(ID.capes29, l).pontos.find(p => p.chave === "abrangencia")!;
    expect([ab.atual, ab.hermesExibicao]).toEqual(["Nacional", "Internacional"]);
    expect(ab.opcoes.map(o => o.valor)).toEqual(["nacional", "internacional", "pendente"]);
    expect(ab.opcoes[0].explicacao).toMatch(/Território elegível/);
    expect(ab.opcoes[1].explicacao).toMatch(/Cooperação e destino/);
    expect(alteracoesPrevistas(item(ID.capes29, l), {}).some(a => a.campo === "Abrangência")).toBe(false);
    expect(alteracoesPrevistas(item(ID.capes29, l), { [ID.capes29]: { abrangencia: "internacional" } })).toContainEqual({ campo: "Abrangência", de: "Nacional", para: "Internacional" });
    expect(alteracoesPrevistas(item(ID.capes29, l), { [ID.capes29]: { abrangencia: "nacional" } }).some(a => a.campo === "Abrangência")).toBe(false);
  });

  it("valores ficam fora do lote: nada de valor entra nas alterações previstas", () => {
    const { d } = tudoDecidido();
    for (const i of lote().itens) {
      expect(i.dossie.valores).toMatch(/não confirma|Nenhum valor|sem confirmação|nem confirmado/);
      expect(alteracoesPrevistas(i, d).some(a => /valor/i.test(a.campo))).toBe(false);
    }
    expect(DOSSIE.find(x => x.id === ID.capes31)!.valores).toMatch(/Não é valor por projeto/);
    expect(DOSSIE.find(x => x.id === ID.illinois)!.valores).toMatch(/nenhum valor em reais é inferido/);
  });

  it("CONFAP 121: a data oficial é 13/04/2027; o 14/04 do Hermes aparece como divergência, sem horário inventado", () => {
    const p = item(ID.confap121).pontos.find(x => x.chave === "prazo")!;
    expect(p.atual).toBe("13/04/2027, horário não declarado na fonte");
    expect(p.hermesExibicao).toBe("14/04/2027");
    expect(p.conflitos.join(" ")).toMatch(/13\/04\/2027, às 17h \(CEST\), que são 12h de Brasília/);
    expect(item(ID.confap121).pontos.find(x => x.chave === "resumo_tldr")!.hermesExibicao).toMatch(/14 de abril de 2027/);
    expect(item(ID.confap121).pontos.find(x => x.chave === "resumo_tldr")!.corrigida).not.toMatch(/14 de abril/);
  });

  it("Move Africa: inscrição futura nunca vira aberta; fica em planejamento e não pode ser publicada", () => {
    const m = item(ID.capes31);
    expect(m.situacao).toBe("futura");
    expect(m.trilha).toBe("planejamento");
    expect(m.cronograma.map(r => [r.inicio, r.fim, r.hora, r.estado])).toEqual([["03/05/2027", "31/05/2027", "17h (horário de Brasília)", "futura"], ["02/03/2028", "30/03/2028", "17h (horário de Brasília)", "futura"]]);
    const { d, c } = tudoDecidido();
    expect(avaliarItem(m, d, c).destino).toBe("fila");
    // Negativo: dentro da janela de inscrição, a mesma chamada volta a ser candidata.
    expect(item(ID.capes31, lote(editais, rodadas, docs, new Date("2027-05-10T12:00:00Z").getTime())).trilha).toBe("publicacao");
    // CAPES 29 está aberta agora e preserva as chamadas de 2028 e 2029.
    expect(item(ID.capes29).cronograma.map(r => `${r.fim} ${r.hora} ${r.estado}`)).toEqual(["24/02/2027 17h (horário de Brasília) aberta", "23/02/2028 17h (horário de Brasília) aberta", "21/02/2029 17h (horário de Brasília) aberta"]);
  });

  it("sete chamadas: prazos vencidos validados nas rodadas, horário só quando declarado", () => {
    const l = lote();
    const prazo = (id: string) => { const r = item(id, l).cronograma; return `${r[r.length - 1].fim} ${r[r.length - 1].hora}`; };
    expect(SETE.map(prazo)).toEqual([
      "10/06/2026 17h (horário de Brasília)", "09/08/2026 null", "13/07/2026 17h (horário de Brasília)", "03/07/2026 17h (horário de Brasília)",
      "14/12/2026 17h (horário de Brasília)", "02/12/2026 13h (CET)", "22/12/2026 17h59 (fuso não declarado)",
    ]);
    for (const id of SETE) {
      const i = item(id, l);
      expect([i.trilha, i.situacao, i.bloqueios]).toEqual(["acompanhamento", "encerrada", []]);
      expect(alteracoesPrevistas(i, { [id]: { retirada: "acompanhar" } })).toEqual([]);
    }
    expect(item(ID.forest, l).cronograma[0].observacao).toMatch(/2ª fase \(propostas completas, 02\/06\/2027\) é RESTRITA/);
    expect(item(ID.elas, l).cronograma[0].observacao).toMatch(/Ciclo 2 \(12\/01\/2028 a 04\/02\/2028\) é RESTRITO/);
    // Negativo: com prazo de inscrição ainda futuro, a chamada não sai das novas inscrições, mesmo com a decisão.
    const futuro = lote(editais, rodadas.map(r => r.edital_id === ID.capes17 ? { ...r, prazo_fim: "2027-01-20T20:00:00+00:00" } : r));
    expect(item(ID.capes17, futuro).bloqueios[0]).toMatch(/rodada de inscrição em andamento ou futura \(20\/01\/2027\)/);
    expect(avaliarItem(item(ID.capes17, futuro), { [ID.capes17]: { retirada: "acompanhar" } }).destino).toBe("fila");
    // Negativo: sem rodada, não há prazo para validar.
    expect(item(ID.capes5, lote(editais.map(e => e.id === ID.capes5 ? { ...e, oe_rodada: [] } : e), rodadas.filter(r => r.edital_id !== ID.capes5))).bloqueios[0]).toMatch(/Sem prazo registrado/);
  });

  it("CAPES 21: retificação não cadastrada e abrangência regional são exceções que pedem ciência", () => {
    const i = item(ID.capes21);
    expect(i.excecoes.map(x => x.chave)).toEqual(["retificacao", "abrangencia"]);
    expect(i.excecoes[0].evidencias![0]).toMatchObject({ local: "item 5, Leia-se, p. 2", trecho: "Data limite para submissão das propostas. Até 14 de dezembro de 2026." });
    expect(docs.some(d => d.edital_id === ID.capes21 && d.url.includes("2935908"))).toBe(false);
    expect(avaliarItem(i, { [ID.capes21]: { retirada: "acompanhar" } }).destino).toBe("fila");
    expect(avaliarItem(i, { [ID.capes21]: { retirada: "acompanhar" } }, { [ID.capes21]: ["retificacao", "abrangencia"] }).destino).toBe("acompanharia");
    // Quando a alteração estiver cadastrada, a exceção deixa de aparecer.
    const comDoc = lote(editais, rodadas, [...docs, { edital_id: ID.capes21, rotulo: "Alteração", url: "https://www.gov.br/capes/x/edital_2935989_sei_2935908_edital_21_2026___alteracao.pdf" }]);
    expect(item(ID.capes21, comDoc).excecoes.map(x => x.chave)).toEqual(["abrangencia"]);
  });

  it("Brasil–Illinois: português da diretriz oferecido, resumo novo com divergências, sem prazo registrado nem valor em reais", () => {
    const i = item(ID.illinois);
    expect([i.trilha, i.situacao, i.cronograma]).toEqual(["ajuste", "sem_rodada", []]);
    const qp = i.pontos.find(p => p.chave === "quem_pode")!, resumo = i.pontos.find(p => p.chave === "resumo_tldr")!;
    expect(qp.atual).toMatch(/^From the Brazilian side/);
    expect(qp.hermesExibicao).toMatch(/^O proponente deve atender a todos os critérios de elegibilidade/);
    expect(qp.opcoes.find(o => o.valor === "hermes")!.indisponivel).toBeUndefined();
    expect(resumo.hermesExibicao).toMatch(/no prazo registrado na ficha/);
    expect(resumo.opcoes.find(o => o.valor === "hermes")!.indisponivel).toBeTruthy();
    expect(resumo.corrigida).not.toMatch(/prazo registrado|R\$/);
    const d = { [ID.illinois]: { quem_pode: "hermes", resumo_tldr: "corrigida" } };
    expect(avaliarItem(i, d).destino).toBe("ajustaria");
    expect(alteracoesPrevistas(i, d).map(a => a.campo)).toEqual(["Público elegível", "Em resumo (TL;DR)"]);
    expect(simularAceite(lote(), d).filaSimulada).toBe(25);
  });

  it("simulação: 25 sem decisão; 16 com tudo decidido, porque Move Africa não pode ser publicada; nada muda nos dados", () => {
    const antes = JSON.stringify([editais, linhas, rodadas, docs]);
    const l = lote();
    expect(simularAceite(l)).toEqual({ filaAtual: 25, publicariam: 0, acompanhariam: 0, ajustariam: 0, filaSimulada: 25, filaMinima: 16 });
    const { d, c } = tudoDecidido(l);
    expect(simularAceite(l, d, c)).toEqual({ filaAtual: 25, publicariam: 2, acompanhariam: 7, ajustariam: 1, filaSimulada: 16, filaMinima: 16 });
    // Exceção sem ciência ou ponto deixado pendente mantém o edital na fila.
    expect(simularAceite(l, d, {}).acompanhariam).toBe(5);
    expect(simularAceite(l, { ...d, [ID.capes29]: { ...d[ID.capes29], abrangencia: "pendente" } }, c).publicariam).toBe(1);
    // Os cinco CONFAP continuam fora, como antes.
    const f = filaDoLote(editais, linhas, {}, AGORA);
    for (const a of f.analises.filter(x => acompanhamentoConfirmado(x.edital))) expect(podePublicarEmLote(a)).toBe(false);
    expect(JSON.stringify([editais, linhas, rodadas, docs])).toBe(antes);
  });

  it("prévia isolada: gravações do Operon são barradas fora dos endereços de produção", () => {
    const base = "https://x.supabase.co";
    for (const h of ["id-preview-1--1a559eba-0539-4eb6-b753-ea572e9cc56a.lovable.app", "localhost", "qualquer.lovableproject.com"]) expect(hostDePrevia(h)).toBe(true);
    for (const h of ["projetogo.innovago.app", "projetogo.lovable.app", "id-preview--1a559eba-0539-4eb6-b753-ea572e9cc56a.lovable.app"]) expect(hostDePrevia(h)).toBe(false);
    const g = (caminho: string, metodo: string) => gravacaoOperon(base + caminho, metodo, base, RPCS_LEITURA);
    for (const [c, m] of [["/rest/v1/oe_edital?id=eq.1", "PATCH"], ["/rest/v1/oe_extracao", "POST"], ["/rest/v1/oe_documento", "POST"], ["/rest/v1/oe_evento", "POST"], ["/rest/v1/oe_envio", "DELETE"],
      ["/rest/v1/rpc/oe_confirmar_vinculo_telegram", "POST"], ["/functions/v1/operon-ia-extrair", "POST"]]) expect(g(c, m)).toBe(true);
    for (const [c, m] of [["/rest/v1/oe_edital?select=*", "GET"], ["/rest/v1/rpc/oe_is_curador", "POST"], ["/auth/v1/token", "POST"], ["/rest/v1/profiles", "PATCH"]]) expect(g(c, m)).toBe(false);
  });
});

describe("Próximo lote: tela com escritas interceptadas", () => {
  let host: HTMLDivElement, root: Root;
  const esperar = async () => { for (let i = 0; i < 6; i++) await act(async () => { await new Promise(r => setTimeout(r, 0)); }); };
  const clicar = async (el: Element) => { await act(async () => { (el as HTMLElement).click(); }); await esperar(); };
  const montar = async () => {
    await act(async () => { root.render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><CuradoriaLote editais={editais} bloqueado={false} onAbrir={vi.fn()} /></QueryClientProvider>); });
    await esperar();
    const t = [...host.querySelectorAll('[role="tab"]')].find(x => /Próximo lote/.test(x.textContent ?? ""))!;
    await act(async () => { t.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, button: 0 })); });
    await esperar();
  };
  const q = (id: string) => host.querySelector(`[data-testid="${id}"]`)!;
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(AGORA);
    mocks.writes.length = 0; mocks.invoke.mockClear();
    mocks.tabelas = { oe_extracao: dados.extracoes as never, oe_documento: dados.documentos as never, oe_rodada: dados.rodadas as never };
    host = document.createElement("div"); document.body.appendChild(host); root = createRoot(host);
  });
  afterEach(() => { act(() => root.unmount()); host.remove(); vi.useRealTimers(); });

  it("mostra os onze registros, sem JSON, com a fila real em 25 e os cinco CONFAP fora", async () => {
    await montar();
    expect(host.querySelectorAll('[data-testid^="proximo-"]:not([data-testid="proximo-lote"])')).toHaveLength(11);
    expect(q("fila-real").textContent).toBe("25");
    expect(q("fila-simulada").textContent).toBe("25");
    expect(q("proximo-lote").textContent).not.toMatch(/tipo_participante|"participantes"|\{"/);
    expect(q("excecoes-registradas").textContent).toMatch(/CONFAP 107.*arquivado.*5 CONFAP em acompanhamento confirmado \(112, 116, 117, 118, 119\)/s);
    for (const e of editais.filter(acompanhamentoConfirmado)) expect(host.querySelector(`[data-testid="proximo-${e.id}"]`)).toBeNull();
    expect(q(`destino-${ID.capes31}`).textContent).toBe("Simulação: continua na fila");
    expect(mocks.writes).toEqual([]);
  });

  it("decisões individuais e em grupo mudam só a simulação; ao remontar, voltam a 25 e nada foi gravado", async () => {
    await montar();
    await clicar(host.querySelector("#todos-proximo")!);
    await clicar([...host.querySelectorAll("button")].find(b => /Simular retirada das selecionadas \(7\)/.test(b.textContent ?? ""))!);
    // Cinco sem exceção saem; CAPES 16 e 21 esperam a ciência das exceções.
    expect(q("fila-simulada").textContent).toBe("20");
    expect(q(`destino-${ID.capes21}`).textContent).toBe("Simulação: continua na fila");
    for (const k of ["retificacao", "abrangencia"]) await clicar(host.querySelector(`#ciente-${ID.capes21}-${k}`)!);
    expect(q(`destino-${ID.capes21}`).textContent).toBe("Simulação: iria para o acompanhamento");
    expect(q("fila-simulada").textContent).toBe("19");
    // Candidato: o texto do Hermes com contradição não pode ser marcado; a redação corrigida exige clique.
    expect((host.querySelector(`#${CSS.escape(`${ID.capes29}-quem_pode-hermes`)}`) as HTMLButtonElement).disabled).toBe(true);
    for (const o of ["quem_pode-corrigida", "resumo_tldr-hermes", "abrangencia-internacional"]) await clicar(host.querySelector(`#${CSS.escape(`${ID.capes29}-${o}`)}`)!);
    expect(q(`destino-${ID.capes29}`).textContent).toBe("Simulação: seria publicado");
    expect(q("fila-simulada").textContent).toBe("18");
    expect(q(`previsto-${ID.capes29}`).textContent).toMatch(/Abrangência: Internacional/);
    expect(q("fila-real").textContent).toBe("25");
    expect(mocks.writes).toEqual([]);
    expect(mocks.invoke).not.toHaveBeenCalled();
    act(() => root.unmount()); root = createRoot(host);
    await montar();
    expect(q("fila-simulada").textContent).toBe("25");
    expect(mocks.writes).toEqual([]);
  });
});
