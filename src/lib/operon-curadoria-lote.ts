// Curadoria em bloco da tela atual (/editais/curadoria): classifica a fila pela situação vigente, monta a síntese de cada ficha
// e o que seria gravado. Regras puras: nada aqui grava, publica ou arquiva.
import { fmtData, rodadaVigente, situacaoEdital, type EditalRow } from "@/pages/editais/CuradoriaPage";
import { CAMPOS_LIDOS, CAMPOS_REVISAO, revisaoDaCuradoria, type CampoRevisao } from "./operon-curadoria-revisao";
import { faltamParaBusca } from "./operon-termos";
import { cortado, dataProposta, textoLegivel, valorDaLinha, type EditalFicha, type LinhaFicha, type RodadaFicha } from "./operon-ficha-propostas";
import { acompanhamentoConfirmado, transicaoCuradoria } from "./operon-curadoria-state";
import { entradaDoEdital, numeroValor, situacaoValor, textoValor, validarValor } from "./operon-valores";
import { ROTULO_RESTRICAO } from "./operon-v21";

export type GrupoFila = "abertos" | "julgamento" | "encerrados" | "pendencias" | "complementares";
export const ROTULO_GRUPO: Record<GrupoFila, string> = { abertos: "Abertos prontos", julgamento: "Acompanhamento de resultados", encerrados: "Encerrados", pendencias: "Pendências críticas", complementares: "Fontes complementares" };
export type TemaCritico = "elegibilidade" | "prazo" | "abrangencia" | "valor" | "duplicidade";
export const ROTULO_TEMA: Record<TemaCritico, string> = { elegibilidade: "Elegibilidade", prazo: "Prazo", abrangencia: "Abrangência", valor: "Valor", duplicidade: "Duplicidade" };
export interface Critica { tema: TemaCritico; texto: string }
export type OrigemSintese = "curado" | "sugestao" | "lacuna";
export const ROTULO_ORIGEM: Record<OrigemSintese, string> = { curado: "Já na ficha", sugestao: "Sugestão do Hermes", lacuna: "Sem informação" };
export interface LinhaSintese { chave: string; rotulo: string; texto: string; origem: OrigemSintese; /** Texto cortado do coletor que a proposta completa substitui, salvo exceção do curador. */ substitui?: string }
export interface AnaliseLote {
  edital: EditalRow; situacao: string | null; grupo: GrupoFila; criticas: Critica[]; sintese: LinhaSintese[]; notas: string[];
  /** Só sugestões válidas para campos vazios: campo já curado nunca aparece aqui. */ campos: Partial<Record<CampoRevisao, string>>;
  /** Texto cortado do coletor, em rascunho nunca verificado, com proposta completa e válida: troca padrão, com exceção por campo. */ substituicoes: Partial<Record<CampoRevisao, string>>;
  /** Oportunidade única FAPES × CONFAP: a ficha principal é a publicada; a complementar fica vinculada, sem publicação separada nem descarte. */
  vinculos: Vinculo[];
  /** Não bloqueiam, mas exigem o aceite explícito do curador para cada ficha do lote. */ ressalvas: string[]; marcar: { id: string; campo: CampoRevisao; status: "aprovado" | "editado" }[];
}
export interface Vinculo { chave: string; papel: "principal" | "complementar"; outro: EditalRow }
/** Papel de cada fonte na oportunidade única: a FAPES traz a diretriz do ES e a CONFAP a chamada transnacional. */
export const PAPEL_FONTE: Record<string, string> = { fapes: "Diretriz do ES", confap: "Chamada transnacional" };
export const NA_FILA = ["rascunho", "em_revisao"];
const ABRANGENCIA: Record<string, string> = { estadual: "Estadual", nacional: "Nacional", internacional: "Internacional" };
const TEXTUAIS_MARCADOS: CampoRevisao[] = ["objetivo", "recursos", "quem_pode", "requisitos_ies", "contrapartida"];
const ENCERRADAS = ["encerrado", "resultado", "revogado"];
const limpo = (v: string | null | undefined) => (v ?? "").trim();
const dia = (v: string | null) => { const m = /^(\d{2})\/(\d{2})\/(\d{4})/.exec(v ?? ""); return m ? Date.UTC(+m[3], +m[2] - 1, +m[1]) : null; };
const umDia = (a: string | null, b: string | null) => { const x = dia(a), y = dia(b); return x !== null && y !== null && Math.abs(x - y) === 86400000; };

/** Análise de um edital da fila, sem considerar duplicidades (que dependem dos demais). */
export function analisarEdital(edital: EditalRow, linhas: LinhaFicha[], agora = Date.now()): Omit<AnaliseLote, "grupo" | "vinculos"> {
  const rodadas = (edital.oe_rodada ?? []).map(r => ({ ...r, edital_id: edital.id })) as unknown as RodadaFicha[];
  const r = revisaoDaCuradoria(edital as unknown as EditalFicha, rodadas, linhas.filter(l => CAMPOS_LIDOS.includes(l.campo)));
  const situacao = situacaoEdital(edital, agora), aberto = situacao === "aberto";
  const criticas: Critica[] = [], notas: string[] = [];
  const achar = (c: CampoRevisao, re: RegExp) => r.itens[c].alertas.find(a => re.test(a));

  // Elegibilidade
  const qp = r.itens.quem_pode;
  const nuncaVerificado = edital.status_curadoria === "rascunho" && !edital.verificado_em;
  const substituicoes: Partial<Record<CampoRevisao, string>> = {};
  for (const { campo } of CAMPOS_REVISAO.filter(c => c.campo !== "restricao_ies" && c.campo !== "abrangencia")) {
    const it = r.itens[campo];
    if (nuncaVerificado && it.atual && cortado(it.atual) && it.situacao === "alternativa" && it.valorProposto) substituicoes[campo] = it.valorProposto;
  }
  const qpAlerta = achar("quem_pode", /diverge|Divergência institucional|formato inválido/i);
  const qpEstruturada = achar("quem_pode", /Proposta estruturada por participante/);
  if (qpEstruturada && (!qp.atual || cortado(qp.atual))) criticas.push({ tema: "elegibilidade", texto: `Público elegível: ${qpEstruturada}` });
  else if (qp.atual && qpAlerta && !substituicoes.quem_pode && !cortado(qp.atual)) criticas.push({ tema: "elegibilidade", texto: `Público elegível: ${qpAlerta}` });
  else if (!qp.atual && !qp.valorProposto && aberto) criticas.push({ tema: "elegibilidade", texto: `Público elegível sem texto utilizável${qp.alertas[0] ? `: ${qp.alertas[0]}` : " na ficha e nas propostas vigentes."}` });
  const ri = r.itens.restricao_ies;
  const riAlerta = achar("restricao_ies", /diverge|Divergência institucional|Restrição específica por papel/i);
  if (riAlerta) criticas.push({ tema: "elegibilidade", texto: `Restrição para IES: ${riAlerta}` });
  // A matriz por papel é só consulta (nada dela é gravado). Vira crítica apenas quando a ficha sairia sem restrição havendo restrição proposta.
  const restricaoFinal = ri.atual ?? (ri.situacao === "sugestao" ? ri.valorProposto : null);
  const restritivos = r.papeis.filter(p => p.restritivo).length, emAnalise = r.papeis.filter(p => p.bloqueios.length > 0 && !p.restritivo).length;
  if (restritivos && !riAlerta && (!restricaoFinal || restricaoFinal === "sem_restricao" || restricaoFinal === "nao_informado"))
    criticas.push({ tema: "elegibilidade", texto: `O Hermes propõe ${restritivos} ${restritivos === 1 ? "restrição por papel" : "restrições por papel"}, mas a ficha sairia sem restrição para IES.` });
  else if (restritivos) notas.push(`${restritivos} ${restritivos === 1 ? "restrição por papel proposta" : "restrições por papel propostas"} pelo Hermes: somente consulta, não gravada pelo lote.`);
  if (emAnalise) notas.push(`${emAnalise} ${emAnalise === 1 ? "classificação por papel aguarda" : "classificações por papel aguardam"} análise e não entram na ficha.`);

  // Prazo
  const propostasPrazo = r.vigentes.filter(l => l.campo === "prazo_submissao");
  const FLUXO = /fluxo\s+cont[ií]nuo/i;
  // Comprovado: consta na proposta de prazo ou no trecho literal de origem de uma proposta vigente. Menção só em resumo é exibida, mas não dispensa datas.
  const fluxoContinuo = propostasPrazo.some(l => FLUXO.test(`${l.valor ?? ""} ${l.trecho_origem ?? ""}`)) || r.vigentes.some(l => FLUXO.test(l.trecho_origem ?? ""));
  const fluxoMencionado = fluxoContinuo || r.vigentes.some(l => l.status === "pendente" && FLUXO.test(textoLegivel(l.valor) ?? "")) || FLUXO.test(`${edital.resumo_tldr ?? ""} ${edital.recursos ?? ""} ${edital.objetivo ?? ""}`);
  const comData = rodadas.filter(x => x.prazo_fim || x.abertura || x.resultado_em);
  if (edital.situacao && edital.situacao !== situacao && edital.situacao !== "aberto") {
    const futura = rodadas.map(x => x.prazo_fim).filter((p): p is string => !!p && new Date(p).getTime() >= agora).sort()[0];
    criticas.push({ tema: "prazo", texto: `A fonte registra "${edital.situacao.replace("_", " ")}", mas há rodada com prazo futuro${futura ? ` (${fmtData(futura)})` : ""}. Confirme a situação antes de publicar ou arquivar.` });
  }
  // Fuso: a rodada guarda o instante (23h59 de Brasília = 02h59 UTC do dia seguinte). Proposta só com data confere se bater com o dia
  // de Brasília ou com o dia UTC do mesmo instante; só diferença real de data vira divergência.
  const diasRegistrados = rodadas.map(x => dia(fmtData(x.prazo_fim)));
  const diasUtc = rodadas.filter(x => x.prazo_fim).map(x => new Date(x.prazo_fim!).toISOString().slice(0, 10));
  const mesmoInstante = (id: string) => { const bruto = limpo(r.vigentes.find(l => l.id === id)?.valor); return /^\d{4}-\d{2}-\d{2}$/.test(bruto) && diasUtc.includes(bruto); };
  for (const p of r.prazos.filter(p => p.situacao === "diverge" && p.rotulo === "Prazo de submissão" && !diasRegistrados.includes(dia(p.exibicao) ?? NaN) && !mesmoInstante(p.id)))
    criticas.push({ tema: "prazo", texto: `Prazo proposto pelo Hermes (${p.exibicao}) diverge do registrado na ficha (${p.registrado})${umDia(p.exibicao, p.registrado) ? ": diferença de um dia, possivelmente de fuso horário" : ""}.` });
  if (aberto && !comData.length && !fluxoContinuo && propostasPrazo.length) {
    const l = propostasPrazo[0], diaProposto = dataProposta(valorDaLinha(l))?.dia ?? null;
    const exib = r.prazos.find(p => p.id === l.id)?.exibicao ?? "sem data legível";
    const fim = diaProposto ? (/^\d{4}-/.test(diaProposto) ? new Date(`${diaProposto}T23:59:59-03:00`).getTime() : (dia(diaProposto) ?? NaN) + 97199000) : NaN;
    const passou = Number.isFinite(fim) && fim < agora;
    criticas.push({ tema: "prazo", texto: passou
      ? `O prazo proposto pelo Hermes (${exib}) já passou e a ficha não tem rodada registrada: a situação "aberto" precisa ser confirmada.`
      : `Há prazo proposto pelo Hermes (${exib}) ainda não registrado na ficha. Registre a rodada na ficha individual.` });
  }

  // Abrangência
  const abAlerta = achar("abrangencia", /diverge|Divergência|sem evidência explícita/i);
  if (abAlerta) criticas.push({ tema: "abrangencia", texto: `Abrangência: ${abAlerta}` });

  // Valor: o lote nunca confirma; só aponta inconsistência.
  const erroValor = validarValor(entradaDoEdital(edital));
  const propostaValor = linhas.find(l => l.campo === "valor_total" && l.status === "pendente");
  const vProposto = propostaValor ? Number(propostaValor.valor) : NaN, vFicha = numeroValor(edital.valor_total_reais);
  if (erroValor) criticas.push({ tema: "valor", texto: `Valor da ficha inconsistente: ${erroValor}` });
  else if (Number.isFinite(vProposto) && vFicha !== null && Math.abs(vProposto - vFicha) > 0.005) criticas.push({ tema: "valor", texto: `O valor da ficha (${textoValor(edital)}) diverge do valor proposto pelo Hermes.` });

  const campos: Partial<Record<CampoRevisao, string>> = {};
  for (const { campo } of CAMPOS_REVISAO) { const it = r.itens[campo]; if (it.situacao === "sugestao" && it.valorProposto) campos[campo] = it.valorProposto; }
  const marcar: AnaliseLote["marcar"] = [];
  for (const c of TEXTUAIS_MARCADOS) {
    // A proposta estruturada ainda exige revisão dos papéis; nem a ficha anterior nem o texto sugerido autorizam marcar sua revisão.
    if (c === "quem_pode" && qpEstruturada) continue;
    const it = r.itens[c], final = limpo(campos[c] ?? substituicoes[c] ?? it.atual), extraido = limpo(it.linha ? textoLegivel(it.linha.valor) : null);
    // Texto de proposta estruturada ainda não conferido: publicar a ficha não marca essa proposta como revisada.
    if (it.alertas.some(a => /Proposta estruturada por participante/.test(a))) continue;
    if (it.linha && it.linha.status === "pendente" && final && extraido) marcar.push({ id: it.linha.id, campo: c, status: final === extraido ? "aprovado" : "editado" });
  }

  const texto = (c: CampoRevisao, lacuna: string, rotulo: (v: string) => string = v => v): LinhaSintese => {
    const it = r.itens[c], def = CAMPOS_REVISAO.find(x => x.campo === c)!;
    return substituicoes[c] ? { chave: c, rotulo: def.rotulo, texto: substituicoes[c]!, origem: "sugestao", substitui: it.atual ?? "" }
      : it.atual ? { chave: c, rotulo: def.rotulo, texto: rotulo(it.atual), origem: "curado" }
      : campos[c] ? { chave: c, rotulo: def.rotulo, texto: rotulo(campos[c]!), origem: "sugestao" }
      : { chave: c, rotulo: def.rotulo, texto: lacuna, origem: "lacuna" };
  };
  const vig = rodadaVigente(edital.oe_rodada);
  const prazo: LinhaSintese = situacao === "em_julgamento"
    ? { chave: "prazo", rotulo: "Prazo", texto: `Inscrições encerradas: acompanhamento do resultado${vig?.resultado_em ? ` (previsto para ${fmtData(vig.resultado_em)})` : ""}.`, origem: "curado" }
    : vig?.prazo_fim ? { chave: "prazo", rotulo: "Prazo", texto: `${fluxoMencionado ? "Fluxo contínuo, com inscrições" : "Inscrições"} até ${fmtData(vig.prazo_fim)}`, origem: "curado" }
    : fluxoContinuo ? { chave: "prazo", rotulo: "Prazo", texto: "Fluxo contínuo, conforme o edital. Nenhuma data é gravada.", origem: "sugestao" }
    : { chave: "prazo", rotulo: "Prazo", texto: "Prazo ainda não divulgado. Nenhuma data é presumida.", origem: "lacuna" };
  const sv = situacaoValor(edital);
  const valor: LinhaSintese = sv === "confirmado" ? { chave: "valor", rotulo: "Valor", texto: `${textoValor(edital)}, confirmado`, origem: "curado" }
    : sv === "por_agencia" ? { chave: "valor", rotulo: "Valor", texto: textoValor(edital), origem: "curado" }
    : sv === "nao_confirmado" ? { chave: "valor", rotulo: "Valor", texto: `${textoValor(edital)}, sem confirmação. O lote não confirma valores: confirme na ficha individual, com observação.`, origem: "lacuna" }
    : { chave: "valor", rotulo: "Valor", texto: Number.isFinite(vProposto) ? "Valor proposto pelo Hermes ainda não lançado na ficha. Sai como não informado até a confirmação individual." : "Valor não informado. Nenhum valor é presumido.", origem: "lacuna" };
  const sintese: LinhaSintese[] = [
    texto("resumo_tldr", "Sem resumo: a ficha sai sem TL;DR."),
    texto("quem_pode", "Público elegível não informado."),
    texto("restricao_ies", "Restrição para IES não informada.", v => ROTULO_RESTRICAO[v] ?? v),
    prazo,
    texto("abrangencia", "Abrangência a definir.", v => ABRANGENCIA[v] ?? v),
    texto("recursos", "Recursos não declarados na ficha nem nas propostas vigentes. Nenhum valor é presumido."),
    valor,
    limpo(edital.contrapartida) || campos.contrapartida
      ? { chave: "contrapartida", rotulo: "Contrapartida", texto: limpo(edital.contrapartida) || campos.contrapartida!, origem: limpo(edital.contrapartida) ? "curado" : "sugestao" }
      : { chave: "contrapartida", rotulo: "Contrapartida", texto: "Não confirmada: o portal orienta a consultar o edital oficial.", origem: "lacuna" },
  ];
  const ressalvas: string[] = [];
  for (const c of CAMPOS_REVISAO.filter(c => c.campo !== "restricao_ies" && c.campo !== "abrangencia")) {
    const it = r.itens[c.campo];
    if (it.atual && cortado(it.atual) && !substituicoes[c.campo]) ressalvas.push(`${c.rotulo}: o texto da ficha está cortado e seria publicado assim.`);
  }
  if (aberto && !comData.length && !fluxoContinuo) ressalvas.push("Edital aberto sem datas de inscrição: sai como \"Prazo ainda não divulgado\".");
  return { edital, situacao, criticas, sintese, notas, campos, substituicoes, marcar, ressalvas };
}

// ---- Duplicidades FAPES × CONFAP ----
const IGNORAR = new Set(["CHAMADA", "CHAMADAS", "TRANSNACIONAL", "CONJUNTA", "CONFAP", "FAPES", "PARCERIA", "EDITAL", "PUBLICA", "PARA", "DOS", "DAS", "COM", "THE", "AND", "CALL", "JOINT"]);
export const tokensTitulo = (titulo: string) => new Set(titulo.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase().split(/[^A-Z0-9]+/)
  .filter(t => t.length > 2 && !/^\d+$/.test(t) && !IGNORAR.has(t)));
export function semelhancaTitulos(a: string, b: string): number {
  const A = tokensTitulo(a), B = tokensTitulo(b);
  if (!A.size || !B.size) return 0;
  const comuns = [...A].filter(t => B.has(t)).length;
  if (comuns === Math.min(A.size, B.size)) return 1;
  return comuns / (A.size + B.size - comuns);
}
export interface ParDuplicado { chave: string; fapes: EditalRow; confap: EditalRow }
/** Ajustes do curador ao padrão: id do registro que será a ficha principal, ou "distintos" quando não são a mesma oportunidade. Vale só na sessão. */
export type DecisoesPares = Record<string, string>;
export function paresDuplicados(editais: EditalRow[]): ParDuplicado[] {
  const vivos = editais.filter(e => e.status_curadoria !== "descartado");
  const fapes = vivos.filter(e => e.oe_fonte?.slug === "fapes"), confap = vivos.filter(e => e.oe_fonte?.slug === "confap");
  return fapes.flatMap(f => confap.filter(c => semelhancaTitulos(f.titulo, c.titulo) >= 0.5).map(c => ({ chave: `${f.id}|${c.id}`, fapes: f, confap: c })))
    .filter(p => NA_FILA.includes(p.fapes.status_curadoria) || NA_FILA.includes(p.confap.status_curadoria));
}
/** Ficha principal da oportunidade única: a já publicada, senão a escolhida pelo curador, senão a da FAPES (diretriz do ES). null = oportunidades distintas. */
export function principalDoPar(p: ParDuplicado, decisoes: DecisoesPares = {}): EditalRow | null {
  const d = decisoes[p.chave];
  if (d === "distintos") return null;
  if (p.fapes.status_curadoria === "publicado") return p.fapes;
  if (p.confap.status_curadoria === "publicado") return p.confap;
  return d === p.confap.id ? p.confap : p.fapes;
}
const fonteDe = (e: EditalRow) => `${PAPEL_FONTE[e.oe_fonte?.slug ?? ""] ?? "Outra fonte"} (${e.oe_fonte?.nome ?? "fonte"}${e.numero && e.numero.toLowerCase() !== "s/n" ? ` nº ${e.numero}` : ""})`;
/** Divergência de situação ou prazo entre as duas fontes da mesma oportunidade: não bloqueia, mas exige aceite. Nenhuma data é copiada entre fichas. */
export function divergenciaDeFontes(e: EditalRow, outro: EditalRow, agora = Date.now()): string | null {
  const sA = situacaoEdital(e, agora), sB = situacaoEdital(outro, agora);
  const pA = rodadaVigente(e.oe_rodada)?.prazo_fim ?? null, pB = rodadaVigente(outro.oe_rodada)?.prazo_fim ?? null;
  const prazoDifere = !!pA && !!pB && fmtData(pA) !== fmtData(pB);
  const fonteDifere = !!outro.situacao && outro.situacao !== sB;
  if (sA === sB && !prazoDifere && !fonteDifere) return null;
  const rot = (x: string | null) => x ? x.replace("_", " ") : "situação a definir";
  return `As fontes divergem: esta ficha consta como "${rot(sA)}"${pA ? `, com prazo até ${fmtData(pA)}` : ", sem prazo registrado"}; a ${fonteDe(outro)} ${fonteDifere ? `registra "${rot(outro.situacao)}" na fonte` : `consta como "${rot(sB)}"`}${pB ? `, com rodada até ${fmtData(pB)}` : ", sem prazo registrado"}. Nenhuma data é copiada entre as fichas.`;
}

export interface FilaLote { analises: AnaliseLote[]; pares: ParDuplicado[]; grupos: Record<GrupoFila, AnaliseLote[]>; /** Pares mantidos no padrão, sem ajuste do curador nesta sessão. */ paresSemDecisao: number }
export function filaDoLote(editais: EditalRow[], linhasPorEdital: Record<string, LinhaFicha[]>, decisoes: DecisoesPares = {}, agora = Date.now()): FilaLote {
  const pares = paresDuplicados(editais);
  const analises = editais.filter(e => NA_FILA.includes(e.status_curadoria)).map((e): AnaliseLote => {
    const a = analisarEdital(e, linhasPorEdital[e.id] ?? [], agora);
    const criticas = [...a.criticas], notas = [...a.notas], ressalvas = [...a.ressalvas], vinculos: Vinculo[] = [];
    for (const p of pares.filter(p => p.fapes.id === e.id || p.confap.id === e.id)) {
      const outro = p.fapes.id === e.id ? p.confap : p.fapes, principal = principalDoPar(p, decisoes);
      if (!principal) continue;
      if (principal.id !== e.id) { vinculos.push({ chave: p.chave, papel: "complementar", outro }); continue; }
      vinculos.push({ chave: p.chave, papel: "principal", outro });
      notas.push(`Oportunidade única: esta é a ficha publicada. A ${fonteDe(outro)} permanece vinculada como fonte complementar, sem publicação separada e sem descarte.`);
      const div = divergenciaDeFontes(e, outro, agora);
      if (div) ressalvas.push(div);
      else if (!rodadaVigente(e.oe_rodada)?.prazo_fim && rodadaVigente(outro.oe_rodada)?.prazo_fim)
        notas.push(`A ${fonteDe(outro)} registra rodada até ${fmtData(rodadaVigente(outro.oe_rodada)!.prazo_fim!)}. A data não é copiada para esta ficha.`);
    }
    // Fonte complementar não é publicada de novo nem arquivada: sai dos lotes e fica junto da ficha principal.
    const acompanhamento = acompanhamentoConfirmado(e);
    if (acompanhamento) notas.push("Segunda fase: acompanhamento confirmado, sem publicação ou arquivamento. Cronogramas, fontes e coletores preservados.");
    const grupo: GrupoFila = acompanhamento ? "julgamento" : vinculos.some(v => v.papel === "complementar") ? "complementares" : criticas.length ? "pendencias" : a.situacao === "aberto" ? "abertos" : a.situacao === "em_julgamento" ? "julgamento"
      : a.situacao && ENCERRADAS.includes(a.situacao) ? "encerrados" : "pendencias";
    if (!criticas.length && grupo === "pendencias") criticas.push({ tema: "prazo", texto: "Situação do edital não definida." });
    return { ...a, criticas, notas, ressalvas, vinculos, grupo };
  });
  const grupos = { abertos: [], julgamento: [], encerrados: [], pendencias: [], complementares: [] } as Record<GrupoFila, AnaliseLote[]>;
  for (const a of analises) grupos[a.grupo].push(a);
  return { analises, pares, grupos, paresSemDecisao: pares.filter(p => !decisoes[p.chave]).length };
}

export const podePublicarEmLote = (a: AnaliseLote) => !acompanhamentoConfirmado(a.edital) && !faltamParaBusca(a.edital).length && (a.grupo === "abertos" || a.grupo === "julgamento") && NA_FILA.includes(a.edital.status_curadoria);
export const podeArquivarEmLote = (a: AnaliseLote) => !acompanhamentoConfirmado(a.edital) && (a.grupo === "encerrados" || a.grupo === "pendencias") && NA_FILA.includes(a.edital.status_curadoria);

/** Só campos vazios com sugestão válida e a transição de publicação. Nunca valor, datas de rodada ou decisões estruturadas. */
export function payloadPublicacao(a: AnaliseLote, agora: string, userId?: string, manterCortados: CampoRevisao[] = []) {
  if (acompanhamentoConfirmado(a.edital)) throw new Error("CONFAP em acompanhamento confirmado: não é publicado nem trabalho pendente.");
  const faltam = faltamParaBusca(a.edital);
  if (faltam.length) throw new Error(`Para publicar, preencha na ficha: ${faltam.join(", ")}.`);
  if (!podePublicarEmLote(a)) throw new Error(a.grupo === "complementares" ? "Fonte complementar de uma oportunidade única: não é publicada separadamente." : "Este edital tem pendência crítica e não pode ser publicado em lote.");
  const trocas = Object.fromEntries(Object.entries(a.substituicoes).filter(([c]) => !manterCortados.includes(c as CampoRevisao)));
  const campos = { ...a.campos, ...trocas } as Partial<Record<CampoRevisao, string>>;
  return { ...campos, ...(campos.resumo_tldr ? { resumo_tldr_atualizado_em: agora } : {}), ...transicaoCuradoria("publicar", agora, userId) };
}
/** Ressalvas que o curador precisa aceitar: as fixas e os textos cortados que ele escolheu manter. */
export function ressalvasDoLote(a: AnaliseLote, manterCortados: CampoRevisao[] = []) {
  return [...a.ressalvas, ...manterCortados.filter(c => a.substituicoes[c]).map(c => `${CAMPOS_REVISAO.find(x => x.campo === c)!.rotulo}: o texto cortado da ficha seria publicado assim.`)];
}
/** Propostas textuais a marcar como revisadas; a que o curador recusou continua pendente. */
export const marcacoesDoLote = (a: AnaliseLote, manterCortados: CampoRevisao[] = []) => a.marcar.filter(m => !(a.substituicoes[m.campo] && manterCortados.includes(m.campo)));
/** Arquivamento existente: status descartado; o banco grava data e motivo "curador". Nada é excluído. */
export function payloadArquivamento(a: AnaliseLote, agora: string) {
  if (!podeArquivarEmLote(a)) throw new Error("Este edital não pode ser arquivado em lote.");
  return transicaoCuradoria("descartar", agora);
}
