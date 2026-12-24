import { describe, expect, it } from "vitest";
import {
  apresentarPrazo, atualizacoesPendentes, EXPLICACAO_ESTADO, propostaSemEquivalentePublicado, ROTULO_ESTADO, avisoFinsLucrativos, confirmarElegibilidade, decidirProposta, estadoDaRodada,
  FILTROS_PADRAO, filtrarCatalogo, linkEvidencia, matrizElegibilidade, montarCronograma, pendenciasPublicacao,
  naturezasDoFiltro, podeAvisarSeguidor, problemaCombinacao, publicoElegivel, respostaParaPerfil, rodadasDeInscricao, situacaoDaChamada, ufsExigidas, type FichaV21,
} from "@/lib/operon-v21";
import { AGORA_EXEMPLO, FICHAS_EXEMPLO } from "@/lib/operon-v21-exemplos";

const ficha = (id: string): FichaV21 => structuredClone(FICHAS_EXEMPLO.find(f => f.id === id)!);
const ids = (l: FichaV21[]) => l.map(f => f.id);
const filtrar = (f: Partial<typeof FILTROS_PADRAO>) => filtrarCatalogo(FICHAS_EXEMPLO, { ...FILTROS_PADRAO, ...f }, AGORA_EXEMPLO);

describe("Operon v2.2: elegibilidade", () => {
  it("teste 1: IES privada sem fins permitida e com fins proibida no mesmo edital e papel, lado a lado", () => {
    const capes = ficha("ex-capes-11");
    const grupo = matrizElegibilidade(capes.elegibilidade).find(g => g.tipo === "ies")!;
    expect(grupo).toMatchObject({ tipo: "ies", papel: "executora" });
    expect(grupo.linhas.map(l => [l.natureza, l.estado])).toEqual([
      ["publica", "permitido"], ["privada_sem_fins_lucrativos", "permitido"], ["privada_com_fins_lucrativos", "proibido"],
    ]);
    expect(respostaParaPerfil(capes, { tipo: "ies", natureza: "privada_sem_fins_lucrativos" })).toBe("permitido");
    expect(respostaParaPerfil(capes, { tipo: "ies", natureza: "privada_com_fins_lucrativos" })).toBe("proibido");
  });

  it("ICT só admite natureza pública ou privada sem fins lucrativos (Lei 10.973/2004, art. 2º, V)", () => {
    expect(naturezasDoFiltro("ict")).toEqual(["publica", "privada_sem_fins_lucrativos"]);
    expect(naturezasDoFiltro("ies")).toEqual(["publica", "privada_sem_fins_lucrativos", "privada_com_fins_lucrativos"]);
    expect(naturezasDoFiltro("empresa")).toEqual(["privada_com_fins_lucrativos"]);
    expect(problemaCombinacao("ict", "privada_com_fins_lucrativos")).toMatchObject({ codigo: "combinacao_invalida", texto: expect.stringMatching(/10\.973\/2004/) });
    expect(problemaCombinacao("ict", "publica")).toBeNull();
    expect(problemaCombinacao("ies", "privada_com_fins_lucrativos")).toBeNull();
    // nenhum exemplo carrega a combinação inválida
    expect(FICHAS_EXEMPLO.flatMap(f => f.elegibilidade).filter(l => l.tipo_participante === "ict" && l.natureza === "privada_com_fins_lucrativos")).toEqual([]);
    const capes = ficha("ex-capes-11");
    expect(matrizElegibilidade(capes.elegibilidade).find(g => g.tipo === "ict")!.linhas.map(l => l.natureza)).toEqual(["publica", "privada_sem_fins_lucrativos"]);
    expect(respostaParaPerfil(capes, { tipo: "ict", natureza: "privada_com_fins_lucrativos" })).toBe("combinacao_invalida");
  });

  it("combinação inválida vinda de fora não é categoria válida nem vedação do edital: vira pendência e não pode ser confirmada", () => {
    const capes = ficha("ex-capes-11");
    const invalida = { ...capes.elegibilidade[0], id: "x", natureza: "privada_com_fins_lucrativos" as const, estado: "proibido" as const, forma: "proibida" as const };
    const comInvalida = { ...capes, elegibilidade: [...capes.elegibilidade, invalida] };
    expect(pendenciasPublicacao(comInvalida).map(p => p.codigo)).toContain("combinacao_invalida");
    expect(invalida.evidencias).toHaveLength(1); // a evidência original fica para a revisão humana
    expect(() => confirmarElegibilidade({ ...comInvalida, elegibilidade: [{ ...invalida, status: "proposto" }] }, "x", "Ana")).toThrow(/ICT não pode ser privada com fins lucrativos/);
    // mesmo gravada como "permitido", não sustenta resposta alguma
    const permitida = { ...capes, elegibilidade: [{ ...invalida, estado: "permitido" as const, forma: "direta" as const }] };
    expect(publicoElegivel(permitida)).toEqual([]);
  });

  it("ICT de natureza desconhecida é pendência, nunca elegibilidade confirmada; a evidência original fica", () => {
    const confap = ficha("ex-confap-116");
    const ict = confap.elegibilidade.find(l => l.tipo_participante === "ict")!;
    expect(ict).toMatchObject({ natureza: "nao_informado", status: "proposto" });
    expect(ict.evidencias[0].trecho).toMatch(/independent entities/);
    expect(pendenciasPublicacao(confap).map(p => p.codigo)).toEqual(["ict_natureza_desconhecida", "elegibilidade_nao_revisada"]);
    expect(() => confirmarElegibilidade(confap, ict.id, "Ana")).toThrow(/Natureza da ICT não definida/);
    expect(respostaParaPerfil(confap, { tipo: "ict" })).toBe("sem_informacao");
    // ainda que chegasse confirmada, não contaria
    const forcada = { ...confap, elegibilidade: confap.elegibilidade.map(l => l.id === ict.id ? { ...l, status: "confirmado" as const } : l) };
    expect(respostaParaPerfil(forcada, { tipo: "ict", natureza: "publica" })).toBe("sem_informacao");
    expect(publicoElegivel(forcada)).not.toContain("ICT (sob condição)");
  });

  it("chamada empresarial não concede elegibilidade a IES; empresa não se confunde com ICT", () => {
    const finep = ficha("ex-finep-755");
    expect(respostaParaPerfil(finep, { tipo: "empresa", natureza: "privada_com_fins_lucrativos" })).toBe("permitido");
    expect(respostaParaPerfil(finep, { tipo: "ies", natureza: "privada_com_fins_lucrativos" })).toBe("sem_informacao");
    expect(respostaParaPerfil(finep, { tipo: "ies" })).toBe("sem_informacao");
    expect(respostaParaPerfil(finep, { tipo: "ict" })).toBe("sem_informacao");
    expect(publicoElegivel(finep)).toEqual(["Empresa"]);
    expect(ids(filtrar({ visao: "nacional", tipo: "ies", natureza: "privada_com_fins_lucrativos" }).lista)).not.toContain("ex-finep-755");
    // regra de empresa não vira aviso de restrição para IES
    const vedaEmpresa = { ...finep, elegibilidade: finep.elegibilidade.map(l => ({ ...l, estado: "proibido" as const, forma: "proibida" as const })) };
    expect(avisoFinsLucrativos(vedaEmpresa)).toBeNull();
  });

  it("empresa é privada com fins lucrativos por padrão; outra natureza exige evidência expressa", () => {
    expect(problemaCombinacao("empresa", "privada_com_fins_lucrativos")).toBeNull();
    expect(problemaCombinacao("empresa", "publica")?.codigo).toBe("natureza_fora_do_padrao");
    const finep = ficha("ex-finep-755");
    const publica = { ...finep.elegibilidade[0], id: "p", natureza: "publica" as const, status: "proposto" as const, estado: "nao_informado" as const, forma: null, evidencias: [] };
    expect(() => confirmarElegibilidade({ ...finep, elegibilidade: [publica] }, "p", "Ana")).toThrow(/definição expressa/);
    const comProva = { ...publica, evidencias: finep.elegibilidade[0].evidencias };
    expect(confirmarElegibilidade({ ...finep, elegibilidade: [comProva] }, "p", "Ana").elegibilidade[0].status).toBe("confirmado");
  });

  it("teste 1c: incompatibilidade jurídica (CNPq 27) e vedação declarada (CAPES 11) nunca recebem o mesmo estado nem o mesmo aviso", () => {
    const cnpq = ficha("ex-cnpq-27"); const capes = ficha("ex-capes-11");
    const linha = (f: FichaV21) => f.elegibilidade.find(l => l.tipo_participante === "ies" && l.natureza === "privada_com_fins_lucrativos")!;
    expect(linha(cnpq)).toMatchObject({ estado: "incompativel_juridicamente", forma: null });
    expect(linha(capes)).toMatchObject({ estado: "proibido", forma: "proibida" });
    expect(ROTULO_ESTADO.incompativel_juridicamente).not.toBe(ROTULO_ESTADO.proibido);
    expect(EXPLICACAO_ESTADO.incompativel_juridicamente).toMatch(/não veda este participante expressamente/);
    expect(EXPLICACAO_ESTADO.proibido).toMatch(/Vedação declarada/);
    const perfil = { tipo: "ies" as const, natureza: "privada_com_fins_lucrativos" as const };
    expect(respostaParaPerfil(cnpq, perfil)).toBe("incompativel");
    expect(respostaParaPerfil(capes, perfil)).toBe("proibido");
    expect(avisoFinsLucrativos(cnpq)).toMatchObject({ tom: "incompatibilidade", texto: expect.stringMatching(/Não há vedação expressa/) });
    expect(avisoFinsLucrativos(capes)?.tom).toBe("restricao");
    // mesmo que o resumo publicado diga "exclui", a matriz confirmada sem vedação declarada prevalece
    expect(avisoFinsLucrativos({ ...cnpq, restricao_ies: "exclui_privadas_com_fins_lucrativos" })?.tom).toBe("incompatibilidade");
    // incompatível não é elegível nem "sem informação": não entra em nenhuma das duas listas
    const r = filtrar({ visao: "nacional", ...perfil });
    expect(ids(r.lista)).not.toContain("ex-cnpq-27");
    expect(ids(r.semInformacao)).not.toContain("ex-cnpq-27");
    expect(publicoElegivel(cnpq)).toEqual(["ICT"]);
    // a ICT continua elegível na mesma chamada: a restrição é da categoria, não geral
    expect(respostaParaPerfil(cnpq, { tipo: "ict", natureza: "privada_sem_fins_lucrativos" })).toBe("permitido");
    // confirmada, não bloqueia a publicação; sem evidência, não se confirma
    expect(pendenciasPublicacao({ ...cnpq, propostas: [] })).toEqual([]);
    const semProva = { ...cnpq, elegibilidade: [{ ...linha(cnpq), status: "proposto" as const, evidencias: [] }] };
    expect(() => confirmarElegibilidade(semProva, linha(cnpq).id, "Ana")).toThrow(/Sem evidência oficial/);
  });

  it("proposta 'incompatível juridicamente' não vira valor publicado: vai para a matriz e o resumo é escolhido pela curadoria", () => {
    const cnpq = ficha("ex-cnpq-27");
    expect(propostaSemEquivalentePublicado(cnpq.propostas[0])).toBe(true);
    expect(propostaSemEquivalentePublicado(ficha("ex-fapes-01").propostas[0])).toBe(false);
    expect(() => decidirProposta(cnpq, "cnpq27-p1", { acao: "aceitar", curador: "Ana" })).toThrow(/não é um valor do campo publicado/);
    expect(() => decidirProposta(cnpq, "cnpq27-p1", { acao: "editar", valorEditado: "incompativel_juridicamente", curador: "Ana" })).toThrow(/não é um valor do campo publicado/);
    expect(decidirProposta(cnpq, "cnpq27-p1", { acao: "editar", valorEditado: "outra", curador: "Ana" })).toMatchObject({ restricao_ies: "outra" });
    expect(decidirProposta(cnpq, "cnpq27-p1", { acao: "rejeitar", curador: "Ana" }).restricao_ies).toBe("outra");
    expect(pendenciasPublicacao(cnpq).map(p => p.codigo)).toEqual(["proposta_pendente"]);
  });

  it("desconhecido nunca vira autorização", () => {
    expect(respostaParaPerfil(ficha("ex-antiga"), { tipo: "ies" })).toBe("sem_informacao");
    expect(respostaParaPerfil(ficha("ex-cnpq-36"), { tipo: "ies" })).toBe("sem_informacao");
    // proposta ainda não confirmada pela curadoria não conta
    expect(respostaParaPerfil(ficha("ex-fapes-01"), { tipo: "ies", natureza: "privada_sem_fins_lucrativos" })).toBe("sem_informacao");
    expect(avisoFinsLucrativos(ficha("ex-antiga"))).toBeNull();
    expect(avisoFinsLucrativos(ficha("ex-capes-11"))?.tom).toBe("restricao");
  });

  it("a evidência abre o documento oficial na página indicada", () => {
    const capes = ficha("ex-capes-11");
    expect(linkEvidencia(capes.elegibilidade[0].evidencias[0], capes.documentos)).toBe("https://exemplo.invalid/documentos/capes11-edital.pdf#page=2");
  });
});

describe("Operon v2.2: publicação", () => {
  it("teste 2: conflito com duas evidências divergentes bloqueia a publicação", () => {
    const fapes = ficha("ex-fapes-01");
    const conflito = fapes.elegibilidade.find(l => l.estado === "conflito_documental")!;
    expect(conflito.evidencias.filter(e => e.divergente)).toHaveLength(2);
    expect(pendenciasPublicacao(fapes).map(p => p.codigo)).toEqual(["conflito_documental", "elegibilidade_nao_revisada", "proposta_pendente"]);
    expect(() => confirmarElegibilidade({ ...fapes, elegibilidade: [{ ...conflito, evidencias: conflito.evidencias.slice(0, 1) }] }, conflito.id, "Ana")).toThrow(/duas evidências/);
  });

  it("restrição em branco bloqueia quando o documento trata do tema; ficha sem pendência passa", () => {
    expect(pendenciasPublicacao({ ...ficha("ex-capes-11"), restricao_ies: null, propostas: [] }).map(p => p.codigo)).toEqual(["restricao_vazia"]);
    expect(pendenciasPublicacao(ficha("ex-cnpq-40"))).toEqual([]);
    expect(pendenciasPublicacao({ ...ficha("ex-cnpq-40"), restricao_ies: "pendente_conflito" })[0].codigo).toBe("restricao_em_conflito");
  });

  it("teste 7: ficha antiga, sem dados da v2.2, continua publicável e legível", () => {
    const antiga = ficha("ex-antiga");
    expect(pendenciasPublicacao(antiga)).toEqual([]);
    expect(montarCronograma(antiga.rodadas).rodadas).toHaveLength(1);
    expect(situacaoDaChamada(antiga, AGORA_EXEMPLO).situacao).toBe("em_julgamento");
    expect(publicoElegivel(antiga)).toEqual([]);
  });
});

describe("Operon v2.2: cronograma e prazos", () => {
  it("teste 3: três rodadas com etapas, cada etapa presa à sua rodada", () => {
    const { rodadas, orfas } = montarCronograma(ficha("ex-fapes-01").rodadas);
    expect(rodadas.map(r => [r.rodada.id, r.etapas.map(e => e.etapa)])).toEqual([
      ["fapes01-r1", ["resultado_final"]], ["fapes01-r2", ["recurso", "resultado_final"]], ["fapes01-r3", ["contratacao"]],
    ]);
    expect(orfas).toEqual([]);
    expect(new Set(rodadas.map(r => apresentarPrazo(r.rodada).data)).size).toBe(3);
    // as telas antigas só enxergam as rodadas de inscrição, nunca as etapas
    expect(rodadasDeInscricao(ficha("ex-fapes-01").rodadas).map(r => r.id)).toEqual(["fapes01-r1", "fapes01-r2", "fapes01-r3"]);
  });

  it("etapa que aponta rodada de outro edital não é anexada", () => {
    const linhas = [...ficha("ex-cnpq-40").rodadas, { id: "x", edital_id: "ex-cnpq-40", ordem: 9, abertura: null, prazo_fim: null, etapa: "recurso" as const, rodada_id: "fapes01-r1" }];
    const { rodadas, orfas } = montarCronograma(linhas);
    expect(rodadas[0].etapas).toEqual([]);
    expect(orfas.map(o => o.id)).toEqual(["x"]);
  });

  it("teste 4: sem hora oficial ou com conflito de fuso, só a data", () => {
    const semHora = apresentarPrazo(ficha("ex-capes-11").rodadas[0]);
    expect(semHora).toMatchObject({ data: "29/01/2027", horario: null });
    const conflito = apresentarPrazo(ficha("ex-confap-116").rodadas[0]);
    expect(conflito).toMatchObject({ data: "10/11/2026", horario: null });
    // rodada antiga, gravada com 23h59 presumido: a hora não é exibida
    expect(apresentarPrazo({ prazo_fim: "2026-09-01T02:59:00Z" })).toMatchObject({ data: "31/08/2026", horario: null });
    expect(JSON.stringify([semHora, conflito])).not.toMatch(/\d{1,2}[h:]\d{2}/);
  });

  it("chamada internacional mostra a hora declarada e a convertida, com o fuso de origem", () => {
    expect(apresentarPrazo(ficha("ex-confap-116").rodadas[1])).toEqual({
      data: "06/04/2027", horario: { declarado: "15h (CEST)", convertido: "10:00 (horário de Brasília)" }, aviso: null,
    });
    expect(apresentarPrazo(ficha("ex-cnpq-40").rodadas[0]).horario).toEqual({ declarado: "23h59 (horário de Brasília)", convertido: null });
  });

  it("rodada futura nunca aparece como aberta", () => {
    const finep = ficha("ex-finep-755");
    expect(estadoDaRodada(finep.rodadas[0], AGORA_EXEMPLO)).toEqual({ estado: "futura", texto: "Abre em 01/03/2027" });
    expect(situacaoDaChamada(finep, AGORA_EXEMPLO).situacao).toBe("futura");
    expect(ids(filtrar({ visao: "nacional", situacao: "aberta" }).lista)).not.toContain("ex-finep-755");
  });

  it("no dia do encerramento sem hora confirmada, manda conferir a fonte", () => {
    const r = ficha("ex-capes-11").rodadas[0];
    expect(estadoDaRodada(r, new Date("2027-01-29T20:00:00Z").getTime()).texto).toBe("Encerra hoje. Horário não confirmado: confira a fonte");
    expect(estadoDaRodada(r, new Date("2027-01-30T15:00:00Z").getTime()).estado).toBe("encerrada");
  });
});

describe("Operon v2.2: catálogo público", () => {
  it("teste 5: visão nacional só traz chamadas abertas a qualquer UF; visão ES prioriza a FAPES", () => {
    const nacional = ids(filtrar({ visao: "nacional" }).lista);
    expect(nacional).toEqual(expect.arrayContaining(["ex-capes-11", "ex-cnpq-40", "ex-confap-116", "ex-finep-755"]));
    expect(nacional).not.toContain("ex-outra-uf");
    const es = ids(filtrarCatalogo(FICHAS_EXEMPLO.map(f => f.id === "ex-fapes-01" ? { ...f, status_curadoria: "publicado" as const } : f), FILTROS_PADRAO, AGORA_EXEMPLO).lista);
    expect(es[0]).toBe("ex-fapes-01");
    expect(es).not.toContain("ex-outra-uf");
    expect(ufsExigidas(ficha("ex-outra-uf"))).toEqual(["RJ"]);
  });

  it("só publicados aparecem", () => {
    expect(ids(filtrar({ visao: "es" }).lista)).not.toEqual(expect.arrayContaining(["ex-fapes-01", "ex-cnpq-36"]));
  });

  it("filtro por participante: natureza, papel e participação condicionada", () => {
    const empresa = filtrar({ visao: "nacional", tipo: "empresa" });
    expect(ids(empresa.lista)).toEqual(["ex-confap-116", "ex-cnpq-40", "ex-finep-755"]);
    expect(ids(filtrar({ visao: "nacional", tipo: "empresa", incluirCondicionadas: false }).lista)).toEqual(["ex-cnpq-40", "ex-finep-755"]);
    // perfil que a lei não admite: nenhuma chamada, nenhuma "sem informação", e o motivo explicado
    expect(filtrar({ visao: "nacional", tipo: "ict", natureza: "privada_com_fins_lucrativos" })).toEqual({ lista: [], semInformacao: [], aviso: expect.stringMatching(/ICT não pode ser privada com fins lucrativos/) });
    const ict = filtrar({ visao: "nacional", tipo: "ict", natureza: "privada_sem_fins_lucrativos" });
    expect(ids(ict.lista)).toEqual(["ex-capes-11", "ex-cnpq-40", "ex-cnpq-27"]);
    expect(ids(ict.semInformacao)).toContain("ex-confap-116");
    expect(ict.aviso).toBeNull();
    // IES com e sem fins lucrativos recebem respostas diferentes no mesmo catálogo
    expect(ids(filtrar({ visao: "nacional", tipo: "ies", natureza: "privada_sem_fins_lucrativos" }).lista)).toContain("ex-capes-11");
    expect(ids(filtrar({ visao: "nacional", tipo: "ies", natureza: "privada_com_fins_lucrativos" }).lista)).not.toContain("ex-capes-11");
    expect(ids(filtrar({ visao: "nacional", tipo: "ict", papel: "proponente" }).lista)).toEqual([]);
    // sem classificação confirmada, a chamada é contada à parte e não entra como elegível
    expect(ids(empresa.semInformacao)).toEqual(["ex-capes-11", "ex-cnpq-27", "ex-antiga"]);
  });
});

describe("Operon v2.2: decisões da curadoria", () => {
  it("teste 8: retificação marca os campos atingidos e não altera o valor aprovado", () => {
    const capes = ficha("ex-capes-11");
    expect(atualizacoesPendentes(capes)).toEqual([{ documento: expect.objectContaining({ id: "capes11-ret1" }), campos: ["hora_declarada"] }]);
    expect(capes.rodadas[0].hora_declarada).toBeUndefined();
    expect(apresentarPrazo(capes.rodadas[0]).horario).toBeNull();
  });

  it("aceitar publica o valor proposto e registra quem aprovou e quem executou, separados", () => {
    const depois = decidirProposta(ficha("ex-capes-11"), "capes11-p1", { acao: "aceitar", curador: "Ana Curadora", executadoPor: "Hermes (sob ordem)", quando: "2026-12-24T12:00:00Z" });
    expect(depois.rodadas[0]).toMatchObject({ hora_declarada: "23h59", prazo_estado: "confirmado" });
    expect(depois.propostas[0]).toMatchObject({ status: "aprovado", revisado_por: "Ana Curadora" });
    expect(depois.historico).toEqual([{ quando: "2026-12-24T12:00:00Z", campo: "hora_declarada", acao: "aceitar", anterior: null, novo: "23h59", aprovado_por: "Ana Curadora", executado_por: "Hermes (sob ordem)" }]);
    expect(atualizacoesPendentes(depois)).toEqual([]);
  });

  it("rejeitar preserva o valor aprovado; editar grava o valor da curadoria; nada sem curador", () => {
    const fapes = ficha("ex-fapes-01");
    const rejeitada = decidirProposta(fapes, "fapes01-p1", { acao: "rejeitar", curador: "Ana" });
    expect(rejeitada.restricao_ies).toBe("outra");
    expect(rejeitada.propostas[0].status).toBe("descartado");
    expect(rejeitada.historico[0]).toMatchObject({ acao: "rejeitar", anterior: "outra", novo: "outra" });
    const editada = decidirProposta(fapes, "fapes01-p1", { acao: "editar", valorEditado: "exclui_privadas_com_fins_lucrativos", curador: "Ana" });
    expect(editada.restricao_ies).toBe("exclui_privadas_com_fins_lucrativos");
    expect(editada.historico[0]).toMatchObject({ anterior: "outra", novo: "exclui_privadas_com_fins_lucrativos" });
    expect(fapes.restricao_ies).toBe("outra");
    expect(() => decidirProposta(fapes, "fapes01-p1", { acao: "aceitar", curador: " " })).toThrow(/curador/);
    expect(() => decidirProposta(rejeitada, "fapes01-p1", { acao: "aceitar", curador: "Ana" })).toThrow(/já foi revisada/);
    expect(() => decidirProposta(fapes, "fapes01-p1", { acao: "editar", valorEditado: "liberado", curador: "Ana" })).toThrow(/vocabulário/);
  });

  it("horário proposto em edital com várias rodadas exige a escolha da rodada", () => {
    const fapes = { ...ficha("ex-fapes-01"), propostas: [{ ...ficha("ex-capes-11").propostas[0], edital_id: "ex-fapes-01" }] };
    expect(() => decidirProposta(fapes, "capes11-p1", { acao: "aceitar", curador: "Ana" })).toThrow(/Escolha a rodada/);
    expect(decidirProposta(fapes, "capes11-p1", { acao: "aceitar", curador: "Ana", rodadaId: "fapes01-r2" }).rodadas.find(r => r.id === "fapes01-r2")?.hora_declarada).toBe("23h59");
  });

  it("aviso a seguidor exige edital publicado e evento liberado, os dois juntos", () => {
    expect(podeAvisarSeguidor({ status_curadoria: "publicado" }, { liberado: true })).toBe(true);
    expect(podeAvisarSeguidor({ status_curadoria: "publicado" }, { liberado: false })).toBe(false);
    expect(podeAvisarSeguidor({ status_curadoria: "em_revisao" }, { liberado: true })).toBe(false);
  });
});
