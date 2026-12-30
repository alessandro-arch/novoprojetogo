import { acompanhamentoConfirmado } from "@/lib/operon-curadoria-state";
import { oe, situacaoEdital, fmtData, type EditalRow, type Rodada } from "@/pages/editais/CuradoriaPage";
import { correspondeAbrangencia } from "@/components/operon/AbrangenciaBadge";
import { correspondeFonte, type FiltrosFonte } from "@/lib/operon-fontes";

export interface EditalPublicado extends EditalRow { verificado_em: string | null; tipo: string | null; ultimo_evento?: EventoPublicado }
export interface EventoPublicado { id: string; edital_id: string; tipo: string; ocorrido_em: string; liberado: boolean; origem: string | null; valor_anterior: string | null; valor_novo: string | null }
export interface DocumentoPublicado { id: string; tipo: string | null; rotulo: string | null; url: string; versao: number | null; publicado_em: string | null; substituido: boolean }
export interface SeguidorEdital { user_id: string; edital_id: string; canal_email: boolean; canal_telegram: boolean }
export type AbaOperon = "abertos" | "anunciados" | "em_julgamento" | "resultados";
export const ABAS_OPERON: [AbaOperon, string][] = [["abertos", "Abertos"], ["anunciados", "Anunciados"], ["em_julgamento", "Em julgamento"], ["resultados", "Resultados"]];

// Mesmo vocabulário da curadoria, sem modificar sua tela nesta etapa.
export const EVENTOS_OPERON: Record<string, string> = {
  novo_edital: "Novo edital", prazo_alterado: "Prazo alterado", retificacao: "Retificação", errata: "Errata",
  adendo: "Adendo", anexo_novo: "Novo anexo", versao_atualizada: "Versão atualizada", rodada_aberta: "Rodada aberta",
  status_mudou: "Situação alterada", resultado_preliminar: "Resultado preliminar", resultado_final: "Resultado final",
  resultado_retificado: "Resultado retificado", resultado_sem_efeito: "Resultado sem efeito", edital_revogado: "Edital revogado",
  prazo_de_recurso: "Prazo de recurso",
};
export const rotuloEvento = (tipo: string) => EVENTOS_OPERON[tipo] ?? tipo.replace(/_/g, " ");
export const normalizarBusca = (texto: string) => texto.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("pt-BR").trim();
export const numeroEdital = (e: EditalRow) => {
  const numero = e.numero?.trim();
  if (!numero || numero.toLowerCase().replace(/\s/g, "") === "s/n") return "Sem número";
  if (!e.ano) return numero;
  const ano = String(e.ano);
  return /(?:^|\D)\d{4}(?:\D|$)/.test(numero) ? numero : `${numero}/${ano}`;
};
export const temRestricaoIes = (e: EditalRow) => ["exclui_privadas_com_fins_lucrativos", "somente_publicas"].includes(e.restricao_ies ?? "");
/** Valor novo do contrato v2.1: documentos oficiais divergem. Não é restrição confirmada nem autorização. */
export const restricaoIesEmEsclarecimento = (e: EditalRow) => e.restricao_ies === "pendente_conflito";
// Compatibilidade com o banco anterior à fase A: fases com restrição
// explicitamente comprovada no documento oficial. Escopo por fonte, identidade
// e rodada, não por título nem pela presença de uma data futura.
// RAMP: proposta completa só para convidados. SBEP: idem (rascunho, não publicar).
const FASES_RESTRITAS_FAPES: Readonly<Record<string, readonly number[]>> = {
  "82fcc872-d1a9-44dd-90d9-7d0e28f3cd83": [2],
  "c41e73df-84ce-4822-a506-94e38f696879": [1],
};
export const faseRestritaPortal = (e: Pick<EditalRow, "id" | "oe_fonte">, r: Rodada) =>
  e.oe_fonte?.slug === "fapes" && !!FASES_RESTRITAS_FAPES[e.id]?.includes(r.ordem);
const instante = (v?: string | null) => {
  const n = v ? Date.parse(v) : NaN;
  return Number.isFinite(n) ? n : null;
};
const rodadasInscricaoPortal = (e: EditalRow) => (e.oe_rodada ?? []).filter(r => !faseRestritaPortal(e, r));
const rodadaAberta = (r: Rodada, agora: number) => {
  const a = instante(r.abertura), f = instante(r.prazo_fim);
  return (a != null || f != null) && (a ?? -Infinity) <= agora && (f ?? Infinity) >= agora;
};
export const rodadaAbertaPortal = (e: EditalRow, agora = Date.now()): Rodada | null =>
  rodadasInscricaoPortal(e).filter(r => rodadaAberta(r, agora))
    .sort((a, b) => (instante(a.prazo_fim) ?? Infinity) - (instante(b.prazo_fim) ?? Infinity) || a.ordem - b.ordem)[0] ?? null;
export const rodadaAnunciadaPortal = (e: EditalRow, agora = Date.now()): Rodada | null =>
  rodadasInscricaoPortal(e).filter(r => (instante(r.abertura) ?? -Infinity) > agora && (instante(r.prazo_fim) ?? Infinity) >= instante(r.abertura)!)
    .sort((a, b) => instante(a.abertura)! - instante(b.abertura)! || a.ordem - b.ordem)[0] ?? null;
export function situacaoPortal(e: EditalRow, agora = Date.now()): string | null {
  if (e.situacao === "revogado") return "revogado";
  if (acompanhamentoConfirmado(e)) return "em_julgamento";
  if (rodadaAbertaPortal(e, agora)) return "aberto";
  if (rodadaAnunciadaPortal(e, agora)) return "anunciado";
  const restritas = (e.oe_rodada ?? []).filter(r => faseRestritaPortal(e, r));
  if (restritas.some(r => (instante(r.prazo_fim) ?? -Infinity) >= agora || (instante(r.resultado_em) ?? -Infinity) > agora))
    return "em_julgamento";
  // Não inferir nova inscrição da fase final restrita nem apagar resultados.
  if (e.situacao === "resultado" || e.situacao === "encerrado") return e.situacao;
  if (restritas.length && !rodadasInscricaoPortal(e).length) return "em_julgamento";
  return situacaoEdital({ ...e, oe_rodada: rodadasInscricaoPortal(e) }, agora);
}
export const prazoEdital = (e: EditalRow, agora = Date.now()) => {
  if (situacaoPortal(e, agora) !== "aberto") return null;
  return rodadaAbertaPortal(e, agora)?.prazo_fim ?? null;
};
/** A hora operacional só é mostrada quando existe evidência explícita na
 * rodada; nunca converter o fim sintético do dia em hora do edital. */
export function prazoFormatadoPortal(r: Rodada): string {
  if (!r.prazo_fim) return "Prazo a confirmar";
  const texto = `${r.observacao ?? ""} ${r.texto_original ?? ""}`;
  const semHora = /hora(?: de encerramento)? n[ãa]o declarada|sem presumir|conflito de fuso/i.test(texto);
  if (semHora) return `${fmtData(r.prazo_fim)} · horário a confirmar`;
  const ms = instante(r.prazo_fim);
  if (ms == null) return "Prazo a confirmar";
  // Exige hora explícita + fuso e concordância com o instante persistido.
  // Não considerar qualquer horário do trecho (webinar/abertura/resultado).
  const horaBR = new Date(ms).toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" });
  const prova = [...texto.matchAll(/(?:[àa]s\s+|encerramento\s+|\b)(\d{1,2})\s*(?:h\s*(\d{2})?|:(\d{2}))(?:\s*(?:min)?)\s*(?:\(\s*|,\s*)?(BRT|CEST|CET|hor[aá]rio(?: oficial)? de bras[ií]lia)\b/gi)].some(m => {
    const hora = Number(m[1]), min = Number(m[2] ?? m[3] ?? "0");
    if (hora > 23 || min > 59) return false;
    const offset = /^CEST$/i.test(m[4]) ? 2 : /^CET$/i.test(m[4]) ? 1 : -3;
    const utcMin = ((hora - offset + 24) % 24) * 60 + min;
    return new Date(ms).getUTCHours() * 60 + new Date(ms).getUTCMinutes() === utcMin;
  });
  return prova ? `${fmtData(r.prazo_fim)} às ${horaBR} (Brasília)` : `${fmtData(r.prazo_fim)} · horário a confirmar`;
}

export function filtrarPainel(rows: EditalPublicado[], filtros: FiltrosFonte & { busca: string; abrangencia: string }, agora = Date.now()) {
  const busca = normalizarBusca(filtros.busca);
  const base = rows.filter(e => e.status_curadoria === "publicado"
    && correspondeFonte(e, filtros)
    && correspondeAbrangencia(e.abrangencia, filtros.abrangencia)
    && (!busca || normalizarBusca([e.titulo, e.numero, e.categoria, ...(e.areas ?? []), ...(e.palavras_chave ?? [])].filter(Boolean).join(" ")).includes(busca)));
  const abas: Record<AbaOperon, EditalPublicado[]> = {
    abertos: base.filter(e => situacaoPortal(e, agora) === "aberto").sort((a, b) => (prazoEdital(a, agora) ? new Date(prazoEdital(a, agora) ?? "").getTime() : Infinity) - (prazoEdital(b, agora) ? new Date(prazoEdital(b, agora) ?? "").getTime() : Infinity)),
    anunciados: base.filter(e => situacaoPortal(e, agora) === "anunciado").sort((a, b) => instante(rodadaAnunciadaPortal(a, agora)?.abertura)! - instante(rodadaAnunciadaPortal(b, agora)?.abertura)!),
    em_julgamento: base.filter(e => situacaoPortal(e, agora) === "em_julgamento"),
    resultados: base.filter(e => ["resultado", "encerrado"].includes(situacaoPortal(e, agora) ?? "")),
  };
  return abas;
}

const SELECT_EDITAL = "*, oe_fonte(slug,nome,esfera,uf), oe_rodada(ordem,abertura,prazo_fim,resultado_em,texto_original,observacao)";

export interface MarcoEdital {
  id: string; rotulo: string; data: string; proximo: boolean;
  origem?: string | null; valor_anterior?: string | null; valor_novo?: string | null; textoData?: string;
}

/** Datas válidas, eventos liberados e deduplicação por instante e rótulo. */
export function montarLinhaDoTempo(edital: EditalRow, eventos: EventoPublicado[] = [], documentos: DocumentoPublicado[] = [], agora = Date.now()): MarcoEdital[] {
  const marcos: MarcoEdital[] = [];
  const adicionar = (id: string, rotulo: string, data?: string | null, evento?: EventoPublicado, textoData?: string) => {
    if (!data || !Number.isFinite(new Date(data).getTime())) return;
    marcos.push({ id, rotulo, data, proximo: new Date(data).getTime() > agora,
      origem: evento?.origem, valor_anterior: evento?.valor_anterior, valor_novo: evento?.valor_novo, textoData });
  };
  eventos.filter(evento => evento.liberado === true).forEach(evento => adicionar(`evento-${evento.id}`, rotuloEvento(evento.tipo), evento.ocorrido_em, evento));
  (edital.oe_rodada ?? []).forEach((rodada, index) => {
    adicionar(`rodada-${index}-abertura`, faseRestritaPortal(edital, rodada) ? "Abertura da fase restrita" : "Abertura das propostas", rodada.abertura, undefined, fmtData(rodada.abertura));
    adicionar(`rodada-${index}-prazo`, faseRestritaPortal(edital, rodada) ? "Prazo da fase restrita" : "Prazo de submissão", rodada.prazo_fim, undefined, prazoFormatadoPortal(rodada));
    adicionar(`rodada-${index}-resultado`, "Resultado", rodada.resultado_em, undefined, fmtData(rodada.resultado_em));
  });
  const tipos: Record<string, string> = { errata: "Errata", retificacao: "Retificação", resultado: "Resultado", edital: "Edital" };
  documentos.forEach(documento => {
    const tipo = normalizarBusca(documento.tipo ?? "");
    adicionar(`documento-${documento.id}`, tipos[tipo] ?? rotuloEvento(tipo || "Documento"), documento.publicado_em);
  });
  adicionar(`edital-${edital.id}`, "Publicação do edital", edital.publicado_em);
  const unicos = new Map<string, MarcoEdital>();
  marcos.forEach(marco => {
    const chave = `${new Date(marco.data).getTime()}|${normalizarBusca(marco.rotulo)}`;
    if (!unicos.has(chave)) unicos.set(chave, marco);
  });
  return [...unicos.values()].sort((a, b) => new Date(b.data).getTime() - new Date(a.data).getTime());
}
export async function carregarEventosPublicados(id?: string, ids?: string[]): Promise<EventoPublicado[]> {
  if (ids?.length === 0) return [];
  let q = oe.from("oe_evento").select("id,edital_id,tipo,ocorrido_em,liberado,origem,valor_anterior,valor_novo").eq("liberado", true);
  if (id) q = q.eq("edital_id", id);
  if (ids) q = q.in("edital_id", ids);
  const { data, error } = await q.order("ocorrido_em", { ascending: false });
  if (error) throw error;
  // Defesa adicional: nunca renderizar eventos não liberados.
  return ((data ?? []) as EventoPublicado[]).filter(e => e.liberado === true);
}
export async function carregarPainel(): Promise<EditalPublicado[]> {
  const { data, error } = await oe.from("oe_edital").select(SELECT_EDITAL).eq("status_curadoria", "publicado");
  if (error) throw error;
  const rows = (data ?? []) as EditalPublicado[];
  const eventos = await carregarEventosPublicados(undefined, rows.map(e => e.id));
  const ultimos = new Map<string, EventoPublicado>();
  eventos.forEach(e => { if (!ultimos.has(e.edital_id)) ultimos.set(e.edital_id, e); });
  return rows.map(e => ({ ...e, ultimo_evento: ultimos.get(e.id) }));
}
export async function carregarFicha(id: string): Promise<EditalPublicado | null> {
  const { data, error } = await oe.from("oe_edital").select(SELECT_EDITAL).eq("id", id).eq("status_curadoria", "publicado").maybeSingle();
  if (error) throw error;
  return data as EditalPublicado | null;
}
export async function carregarDocumentos(id: string): Promise<DocumentoPublicado[]> {
  const { data, error } = await oe.from("oe_documento").select("id,tipo,rotulo,url,versao,publicado_em,substituido").eq("edital_id", id).order("publicado_em", { ascending: false });
  if (error) throw error;
  return data ?? [];
}
export async function carregarSeguidos(userId: string): Promise<SeguidorEdital[]> {
  const { data, error } = await oe.from("oe_seguidor_edital").select("edital_id,user_id,canal_email,canal_telegram").eq("user_id", userId);
  if (error) throw error;
  return data ?? [];
}
export async function carregarSeguidor(id: string, userId: string): Promise<SeguidorEdital | null> {
  const { data, error } = await oe.from("oe_seguidor_edital").select("edital_id,user_id,canal_email,canal_telegram").eq("edital_id", id).eq("user_id", userId).maybeSingle();
  if (error) throw error;
  return data;
}
export async function alterarSeguimento(id: string, userId: string, seguindo: boolean): Promise<SeguidorEdital | null> {
  if (!userId || !id) throw new Error("Entre no Operon para seguir este edital.");
  const registro = { user_id: userId, edital_id: id, canal_email: true, canal_telegram: false };
  const q = oe.from("oe_seguidor_edital");
  const { error } = seguindo ? await q.delete().eq("edital_id", id).eq("user_id", userId) : await q.insert(registro);
  if (error) throw error;
  return seguindo ? null : registro;
}
export async function alterarCanalTelegram(id: string, userId: string, ativo: boolean): Promise<void> {
  if (!userId || !id) throw new Error("Entre no Operon para alterar seus avisos.");
  const { error } = await oe.from("oe_seguidor_edital").update({ canal_telegram: ativo }).eq("edital_id", id).eq("user_id", userId);
  if (error) throw error;
}