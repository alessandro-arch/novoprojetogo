// Revisão em tela da curadoria atual (/editais/curadoria): o que carregar das propostas vigentes do Hermes, o que só sinalizar
// e o que fica somente para consulta. Regras puras: nada aqui grava, aprova ou publica.
import {
  avaliar, cortado, curadoAtual, dadosDaLinha, dataProposta, defCampo, evidenciaDaLinha, separarVigentes, trechoLegivel, valorDaLinha,
  type EditalFicha, type LinhaFicha, type RodadaFicha,
} from "./operon-ficha-propostas";
import { bloqueios, lerProposta, type LinhaExtracaoElegibilidade } from "./operon-propostas-elegibilidade";
import { ROTULO_ESTADO, ROTULO_NATUREZA, ROTULO_PAPEL, ROTULO_TIPO } from "./operon-v21";

export type CampoRevisao = "resumo_tldr" | "quem_pode" | "restricao_ies" | "abrangencia" | "recursos" | "objetivo" | "requisitos_ies" | "contrapartida";
/** Essenciais aparecem primeiro; os demais ficam recolhidos, salvo pendência crítica. */
export const CAMPOS_REVISAO: { campo: CampoRevisao; rotulo: string; essencial: boolean; hermes: string }[] = [
  { campo: "resumo_tldr", rotulo: "Em resumo (TL;DR)", essencial: true, hermes: "resumo_tldr" },
  { campo: "quem_pode", rotulo: "Público elegível", essencial: true, hermes: "quem_pode" },
  { campo: "restricao_ies", rotulo: "Restrição para IES", essencial: true, hermes: "restricao_ies_sugerida" },
  { campo: "abrangencia", rotulo: "Abrangência", essencial: true, hermes: "abrangencia" },
  { campo: "recursos", rotulo: "Recursos", essencial: true, hermes: "recursos" },
  { campo: "objetivo", rotulo: "Objetivo", essencial: false, hermes: "objetivo" },
  { campo: "requisitos_ies", rotulo: "Da Instituição de Ensino Superior", essencial: false, hermes: "requisitos_ies" },
  { campo: "contrapartida", rotulo: "Contrapartida", essencial: false, hermes: "contrapartida" },
];
/** Todos os campos de oe_extracao que a tela lê; os estruturados são só consulta até as proteções da fase A existirem. */
export const CAMPOS_LIDOS = [...new Set([...CAMPOS_REVISAO.map(c => c.hermes), "areas", "prazo_submissao", "hora_limite_sugerida", "publicado_em",
  "prazo_resultado_preliminar", "elegibilidade_participante", "contrapartida_estruturada"])];
/** Opções que o campo publicado aceita; proposta fora delas nunca é carregada. */
export const RESTRICOES_FORM = ["sem_restricao", "exclui_privadas_com_fins_lucrativos", "somente_publicas", "outra", "nao_informado"];

/** sugestao: ficha vazia e proposta válida; alternativa: ficha com problema e proposta válida; revisar: há problema sem proposta utilizável. */
export type Situacao = "sugestao" | "alternativa" | "conteudo" | "revisar" | "vazio";
export interface ItemRevisao {
  campo: CampoRevisao; atual: string | null; situacao: Situacao;
  /** Valor que pode ir para a revisão em tela; null quando a proposta não é utilizável. */ valorProposto: string | null;
  exibicaoProposta: string; alertas: string[]; critico: boolean; linha: LinhaFicha | null; evidencia: string;
  /** Texto legível, porém incompleto: só entra por cópia manual explícita, para ser completado. */ textoIncompleto: string | null;
}
const limpo = (v: string | null | undefined) => (v ?? "").trim();
const mesmo = (a: string, b: string) => a.replace(/\s+/g, " ").trim() === b.replace(/\s+/g, " ").trim();
const IMPEDE = /Divergência institucional|sem evidência explícita|Restrição específica por papel|Texto possivelmente incompleto|Texto cortado|Proposta estruturada por participante/;
const INCOMPLETO = /Texto possivelmente incompleto|Texto cortado/;
const JSONISH = /^[[{]/;

function item(campo: CampoRevisao, edital: EditalFicha, rodadas: RodadaFicha[], vigentes: LinhaFicha[]): ItemRevisao {
  const atual = limpo(edital[campo]) || null;
  const textual = campo !== "restricao_ies" && campo !== "abrangencia";
  const linha = vigentes.find(l => { const d = defCampo(l.campo); return d.papel === "proposta" && d.destino === campo; }) ?? null;
  const alertas: string[] = [];
  if (atual && textual && JSONISH.test(atual)) alertas.push("A ficha guarda conteúdo em formato inválido neste campo.");
  else if (atual && textual && cortado(atual)) alertas.push("O texto da ficha está cortado (termina com reticências).");
  const base = { campo, atual, linha, exibicaoProposta: "", evidencia: "", textoIncompleto: null, valorProposto: null };
  if (!linha) return { ...base, situacao: !atual ? "vazio" : alertas.length ? "revisar" : "conteudo", alertas, critico: alertas.length > 0 };

  const real = avaliar(linha, edital, rodadas, vigentes), livre = avaliar(linha, { ...edital, [campo]: null }, rodadas, vigentes);
  const avisos = [...new Set([...real.avisos, ...livre.avisos])].filter(a => !a.startsWith("Formato legado"));
  let valor = livre.selecionavel ? livre.valorDestino : null;
  let motivo = livre.selecionavel ? null : livre.motivo;
  if (valor && avisos.some(a => IMPEDE.test(a))) { valor = null; motivo = "Exige revisão humana antes de usar esta proposta."; }
  if (valor && textual && JSONISH.test(valor)) { valor = null; motivo = "Conteúdo em formato inválido: não pode ser aplicado à ficha."; }
  if (valor && campo === "restricao_ies" && !RESTRICOES_FORM.includes(valor)) { valor = null; motivo = "Sem opção equivalente no campo publicado."; }
  const pendente = linha.status === "pendente";
  if (valor && atual && !(textual ? mesmo(valor, atual) : valor === atual)) alertas.push("O conteúdo da ficha diverge da proposta vigente do Hermes.");
  if (pendente) alertas.push(...avisos);
  const problemaNaFicha = alertas.length > 0;
  if (!valor && motivo && pendente && (!atual || problemaNaFicha)) alertas.push(`Proposta do Hermes não carregada: ${motivo}`);
  const texto = JSONISH.test(valorDaLinha(linha)) ? "" : valorDaLinha(linha);
  return {
    ...base, exibicaoProposta: JSONISH.test(livre.exibicao) ? "" : livre.exibicao, evidencia: trechoLegivel(evidenciaDaLinha(linha)), valorProposto: valor,
    textoIncompleto: textual && !valor && pendente && texto && avisos.length > 0 && avisos.every(a => INCOMPLETO.test(a)) ? texto : null,
    situacao: !atual ? (valor ? "sugestao" : "revisar") : !problemaNaFicha ? "conteudo" : valor ? "alternativa" : "revisar",
    alertas: [...new Set(alertas)], critico: alertas.length > 0,
  };
}

/** confere/diverge comparam só o dia com o que a ficha já registra; apoio não tem campo próprio nesta tela. */
export interface PrazoProposto { id: string; rotulo: string; exibicao: string; registrado: string | null; situacao: "confere" | "diverge" | "nao_registrado" | "apoio"; avisos: string[]; evidencia: string }
export interface PapelProposto { id: string; titulo: string; estado: string; restritivo: boolean; condicao: string | null; bloqueios: string[]; evidencia: string }
export interface ContrapartidaProposta { id: string; exigencia: string; modalidade: string | null; lacuna: string | null; evidencia: string }
const EXIGENCIA: Record<string, string> = { obrigatoria: "Obrigatória", dispensada: "Dispensada", condicionada: "Condicionada", nao_informado: "Não informada no edital" };

export function revisaoDaCuradoria(edital: EditalFicha, rodadas: RodadaFicha[], linhas: LinhaFicha[]) {
  const { vigentes, superadas } = separarVigentes(linhas);
  const itens = Object.fromEntries(CAMPOS_REVISAO.map(c => [c.campo, item(c.campo, edital, rodadas, vigentes)])) as Record<CampoRevisao, ItemRevisao>;
  const prazos: PrazoProposto[] = vigentes.filter(l => defCampo(l.campo).secao === "cronograma" && defCampo(l.campo).papel === "proposta" && l.campo !== "rodadas_ia").map(l => {
    const a = avaliar(l, edital, rodadas, vigentes);
    const destino = a.def.destino!;
    const registrado = destino === "hora_declarada" ? null : curadoAtual(destino, edital, rodadas), dia = dataProposta(valorDaLinha(l))?.dia ?? null;
    return { id: l.id, rotulo: a.def.rotulo, exibicao: JSONISH.test(a.exibicao) ? "Conteúdo sem texto legível." : a.exibicao, registrado,
      situacao: destino === "hora_declarada" || !dia ? "apoio" : !registrado ? "nao_registrado" : registrado === dia ? "confere" : "diverge",
      avisos: a.avisos, evidencia: trechoLegivel(evidenciaDaLinha(l)) };
  });
  const papeis: PapelProposto[] = vigentes.filter(l => l.campo === "elegibilidade_participante").map(l => {
    const r = lerProposta(l as LinhaExtracaoElegibilidade);
    if (r.ok === false) return { id: l.id, titulo: "Classificação ilegível", estado: "Não interpretada", restritivo: true, condicao: null, bloqueios: [r.erro], evidencia: "" };
    const p = r.proposta;
    return { id: l.id, titulo: [ROTULO_TIPO[p.tipo_participante], ROTULO_PAPEL[p.papel], ROTULO_NATUREZA[p.natureza]].join(", "), estado: ROTULO_ESTADO[p.estado],
      restritivo: ["proibido", "incompativel_juridicamente", "conflito_documental"].includes(p.estado), condicao: p.condicao, bloqueios: bloqueios(p), evidencia: p.evidencia };
  });
  const contrapartidas: ContrapartidaProposta[] = vigentes.filter(l => l.campo === "contrapartida_estruturada").map(l => {
    const d = dadosDaLinha(l) ?? {};
    const texto = (v: unknown) => typeof v === "string" && v.trim() ? v.trim() : null;
    const primeira = Array.isArray(d.evidencias) ? d.evidencias.find(e => e && typeof e === "object") as Record<string, unknown> | undefined : undefined;
    return { id: l.id, exigencia: EXIGENCIA[String(d.exigencia)] ?? "Não confirmada", modalidade: texto(d.modalidade)?.replace(/_/g, " ") ?? null,
      lacuna: texto(d.motivo_lacuna), evidencia: texto(primeira?.trecho) ?? texto(primeira?.evidencia) ?? trechoLegivel(l.trecho_origem) };
  });
  return { itens, vigentes, superadas, prazos, papeis, contrapartidas };
}
export type RevisaoCuradoria = ReturnType<typeof revisaoDaCuradoria>;
