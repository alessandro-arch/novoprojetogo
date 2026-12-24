import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FINEP_LINHAS } from "./fixtures/finep-elegibilidade";
import {
  agruparPorEdital, bloqueios, comoLinhaProposta, contrapartida, correcaoInicial, decidirElegibilidade, esferasCitadas, identificacaoExplicita,
  lerProposta, papelPendente, parceriaDaLinha, resumoPropostas, tipoParceria, urlSegura, type PropostaElegibilidade,
} from "@/lib/operon-propostas-elegibilidade";
import { FILTROS_PADRAO, filtrarCatalogo, publicoElegivel, respostaParaPerfil, type FichaV21 } from "@/lib/operon-v21";
import { PropostasElegibilidadeLista } from "@/components/operon/v21/PropostasElegibilidade";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const mocks = vi.hoisted(() => ({ from: vi.fn(), toast: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: mocks.from } }));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: "curador1" } }) }));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: mocks.toast }) }));

const grupos = agruparPorEdital(FINEP_LINHAS);
const todas = grupos.flatMap(g => g.propostas);
const doEdital = (numero: string) => grupos.find(g => g.edital.numero === numero)!;
const achar = (numero: string, tipo: string, papel: string, natureza?: string) =>
  doEdital(numero).propostas.find(p => p.tipo_participante === tipo && p.papel === papel && (!natureza || p.natureza === natureza))!;
const fichaCom = (linhas: FichaV21["elegibilidade"]): FichaV21 => ({
  id: "f", titulo: "Chamada Finep", numero: "FINEP-1171625", ano: 2026, fonte: { slug: "finep", nome: "Finep", esfera: "nacional", uf: null },
  situacao: "aberto", status_curadoria: "publicado", abrangencia: "nacional", restricao_ies: "nao_informado", requisitos_ies: null, resumo_tldr: null,
  objetivo: null, quem_pode: null, recursos: null, areas: [], url_oficial: "https://www.finep.gov.br/l/1171625", valor_total_reais: null, valor_tipo: null,
  valor_confirmado_em: null, documentos: [], rodadas: [], elegibilidade: linhas, propostas: [], historico: [],
});

describe("Propostas de elegibilidade da Finep: leitura dos registros individuais", () => {
  it("lê as 22 classificações dos sete editais: 14 permitidas, 2 condicionadas e 6 pendentes", () => {
    expect(grupos.flatMap(g => g.ilegiveis)).toEqual([]);
    expect(resumoPropostas(todas)).toEqual({ total: 22, permitida: 14, condicionada: 2, pendente: 6, restritiva: 0, editais: 7 });
  });

  it("só considera o campo individual pendente e não adivinha vocabulário desconhecido", () => {
    const base = FINEP_LINHAS[0];
    expect(agruparPorEdital([{ ...base, campo: "elegibilidade_participantes_sugerida" }, { ...base, status: "aprovado" }])).toEqual([]);
    expect(lerProposta({ ...base, valor: "não é json" }).ok).toBe(false);
    const fora = lerProposta({ ...base, valor: JSON.stringify({ ...JSON.parse(base.valor!), tipo_participante: "cooperativa" }) });
    expect(fora.ok).toBe(false);
    expect(urlSegura("javascript:alert(1)")).toBeNull();
  });

  it("traz documento base e retificações de cada classificação", () => {
    const p = achar("FINEP-754473", "empresa", "proponente");
    expect(p.documento).toMatchObject({ legenda: "Regulamento", versao: "1.0" });
    expect(p.documento!.url).toMatch(/^https:\/\/www\.finep\.gov\.br\//);
    expect(p.retificacoes).toHaveLength(8);
    expect(achar("FINEP-1060720", "empresa", "proponente").retificacoes).toEqual([]);
  });

  it("diferencia parceria obrigatória de opcional e não presume quando o documento não diz", () => {
    expect(parceriaDaLinha(achar("FINEP-1336861", "outra", "parceira"))).toBe("obrigatoria");
    expect(parceriaDaLinha(achar("FINEP-1171625", "empresa", "parceira"))).toBe("opcional");
    expect(parceriaDaLinha(achar("FINEP-754704", "outra", "parceira"))).toBe("indefinida");
    expect(parceriaDaLinha(achar("FINEP-1060720", "empresa", "proponente"))).toBeNull();
    expect(tipoParceria("participação individual OU em parceria com outra(s) empresa(s) brasileira(s)")).toBe("opcional");
  });

  it("preserva a exigência específica da ICT pública federal sem estendê-la às demais", () => {
    const federal = achar("FINEP-1171625", "ict", "executora", "publica");
    expect(esferasCitadas(federal)).toEqual(["federal"]);
    expect(esferasCitadas(achar("FINEP-1171625", "ict", "coexecutora", "publica"))).toEqual([]);
    expect(esferasCitadas(achar("FINEP-1171625", "ict", "proponente", "privada_sem_fins_lucrativos"))).toEqual([]);
  });

  it("mostra cooperativa como Outra, com identificação explícita", () => {
    const cooperativas = todas.filter(p => p.tipo_participante === "outra");
    expect(cooperativas).toHaveLength(5);
    expect(cooperativas.every(p => identificacaoExplicita(p) === "Cooperativa" && papelPendente(p) && p.estado === "pendente_analise")).toBe(true);
  });

  it("contrapartida: obrigatória, critérios de cálculo e percentual pendente; desconhecido não é inexistente", () => {
    const saude = contrapartida(doEdital("FINEP-754704").propostas[0].condicoes_aplicaveis);
    expect(saude).toMatchObject({ situacao: "obrigatoria", modalidade: "Financeira", percentuais: [] });
    expect(saude.criterios).toHaveLength(2);
    const coopera = contrapartida(doEdital("FINEP-1060720").propostas[0].condicoes_aplicaveis);
    expect(coopera).toMatchObject({ situacao: "obrigatoria", criterios: [], percentuais: [] });
    expect(contrapartida(["limite de 1 proposta"]).situacao).toBe("desconhecida");
    expect(contrapartida(["não há contrapartida"]).situacao).toBe("nao_exigida");
    expect(contrapartida(["contrapartida mínima de 10% do valor do projeto"]).percentuais).toHaveLength(1);
  });
});

describe("Propostas de elegibilidade da Finep: decisão da curadoria", () => {
  const permitida = achar("FINEP-1171625", "ict", "proponente", "privada_sem_fins_lucrativos");
  const cooperativa = achar("FINEP-1336861", "outra", "parceira");

  it("nenhuma proposta nasce aprovada e só a decisão humana gera linha da matriz definitiva", () => {
    expect(todas.map(comoLinhaProposta).every(l => l.status === "proposto" && l.confirmado_por == null)).toBe(true);
    const d = decidirElegibilidade(permitida, "aprovar", "Alessandro", undefined, "2026-12-24T22:00:00Z");
    expect(d).toMatchObject({ status: "aprovado", aprovado_por: "Alessandro" });
    expect(d.linha).toMatchObject({ status: "confirmado", confirmado_por: "Alessandro", estado: "permitido", forma: "direta", tipo_participante: "ict" });
    expect(d.linha!.evidencias[0].trecho).toBe(permitida.evidencia);
    expect(() => decidirElegibilidade(permitida, "aprovar", " ")).toThrow(/curador identificado/);
    expect(decidirElegibilidade(permitida, "rejeitar", "Alessandro").linha).toBeNull();
  });

  it("classificação sem papel confirmado não entra na matriz definitiva", () => {
    expect(bloqueios(cooperativa).join(" ")).toMatch(/Papel não confirmado/);
    expect(() => decidirElegibilidade(cooperativa, "aprovar", "Alessandro")).toThrow();
    const c = { ...correcaoInicial(cooperativa), estado: "condicionado" as const, natureza: "privada_sem_fins_lucrativos" as const, condicao: "Instrumento jurídico com a empresa proponente (Anexo 7)" };
    expect(bloqueios(cooperativa, c).join(" ")).toMatch(/Papel não confirmado/);
    const d = decidirElegibilidade(cooperativa, "corrigir", "Alessandro", { ...c, papelConferido: true });
    expect(d).toMatchObject({ status: "editado", linha: { tipo_participante: "outra", papel: "parceira", estado: "condicionado", forma: "condicionada" } });
  });

  it("natureza não confirmada e análise pendente também impedem a aprovação", () => {
    const c = { ...correcaoInicial(cooperativa), papelConferido: true };
    expect(bloqueios(cooperativa, c).join(" ")).toMatch(/Análise pendente/);
    expect(bloqueios(cooperativa, { ...c, estado: "permitido" }).join(" ")).toMatch(/Natureza jurídica não confirmada/);
    expect(bloqueios({ ...permitida, evidencia: "" }).join(" ")).toMatch(/Sem evidência/);
  });

  it("rejeita ICT privada com fins lucrativos, proposta pelo coletor ou escolhida na correção", () => {
    const invalida: PropostaElegibilidade = { ...permitida, natureza: "privada_com_fins_lucrativos" };
    expect(bloqueios(invalida).join(" ")).toMatch(/ICT não pode ser privada com fins lucrativos/);
    expect(() => decidirElegibilidade(invalida, "aprovar", "Alessandro")).toThrow(/Lei nº 10\.973\/2004/);
    expect(() => decidirElegibilidade(permitida, "corrigir", "Alessandro", { ...correcaoInicial(permitida), natureza: "privada_com_fins_lucrativos" })).toThrow(/ICT não pode ser privada com fins lucrativos/);
    expect(decidirElegibilidade(invalida, "rejeitar", "Alessandro").status).toBe("descartado");
    expect(todas.some(p => p.tipo_participante === "ict" && p.natureza === "privada_com_fins_lucrativos")).toBe(false);
  });

  it("proposta pendente fica fora dos filtros de elegibilidade confirmada; só a aprovada entra", () => {
    const propostas = doEdital("FINEP-1171625").propostas;
    const pendente = fichaCom(propostas.map(comoLinhaProposta));
    expect(respostaParaPerfil(pendente, { tipo: "ict", natureza: "publica" })).toBe("sem_informacao");
    expect(publicoElegivel(pendente)).toEqual([]);
    const filtro = { ...FILTROS_PADRAO, visao: "nacional" as const, tipo: "ict" as const };
    expect(filtrarCatalogo([pendente], filtro).lista).toEqual([]);
    expect(filtrarCatalogo([pendente], filtro).semInformacao).toHaveLength(1);
    const aprovada = fichaCom(propostas.map(p => p.id === permitida.id ? decidirElegibilidade(p, "aprovar", "Alessandro").linha! : comoLinhaProposta(p)));
    expect(filtrarCatalogo([aprovada], filtro).lista).toHaveLength(1);
    expect(respostaParaPerfil(aprovada, { tipo: "ict", natureza: "privada_sem_fins_lucrativos" })).toBe("permitido");
    expect(respostaParaPerfil(aprovada, { tipo: "ict", natureza: "publica" })).toBe("sem_informacao");
    expect(respostaParaPerfil(aprovada, { tipo: "empresa" })).toBe("sem_informacao");
  });
});

describe("Propostas de elegibilidade da Finep: tela", () => {
  let container: HTMLDivElement; let root: Root;
  beforeEach(() => { container = document.createElement("div"); document.body.appendChild(container); root = createRoot(container); });
  afterEach(() => { act(() => root.unmount()); container.remove(); });
  const texto = () => container.textContent ?? "";
  const artigos = (nome: string) => [...container.querySelectorAll<HTMLElement>(`article[aria-label="${nome}"]`)];
  const botao = (el: HTMLElement, nome: string) => [...el.querySelectorAll("button")].find(b => b.textContent === nome)!;
  const vazias = () => texto().split("Vazia. Só entra aqui").length - 1;

  it("mostra os totais, bloqueia a aprovação sem papel confirmado e leva a aprovada para a matriz", () => {
    act(() => root.render(<PropostasElegibilidadeLista linhas={FINEP_LINHAS} curador="Alessandro" />));
    const resumo = container.querySelector('[aria-label="Resumo das propostas"]')!.textContent;
    expect(resumo).toBe("Editais7Propostas22Permitidas14Condicionadas2Pendentes6");
    expect(texto()).toContain("0 de 22 revisadas nesta sessão. Nenhuma proposta é aprovada automaticamente.");
    expect(vazias()).toBe(7);

    const cooperativas = artigos("Outra: Cooperativa como parceira");
    expect(cooperativas).toHaveLength(5);
    expect(botao(cooperativas[0], "Aprovar").disabled).toBe(true);
    expect(cooperativas[0].textContent).toContain("Papel não confirmado no documento");
    expect(texto()).toContain("Parceria obrigatória");
    expect(texto()).toContain("Parceria opcional");
    expect(texto()).toContain("Nenhuma contrapartida estruturada vigente registrada. Isso não significa dispensa.");

    const [ict] = artigos("ICT como executora");
    expect(ict.textContent).toContain("Exigência específica para ICT pública federal");
    act(() => botao(ict, "Aprovar").click());
    expect(ict.textContent).toContain("Aprovada pela curadoria");
    expect(texto()).toContain("1 de 22 revisadas nesta sessão.");
    expect(vazias()).toBe(6);
    expect(texto()).toContain("Confirmado por Alessandro");
    expect(mocks.from).not.toHaveBeenCalled();
  });
});
