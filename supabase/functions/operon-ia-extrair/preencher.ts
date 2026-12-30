import { z } from "npm:zod@3.25.76";
import { ExtractionError, fieldState, MAX_TEXT_CHARS, schemas, SYSTEM_PROMPT, valorLiteral, valorParcial, type Field, type Round } from "./core.ts";

/** Preenchimento da ficha inteira: o que falta, o pedido à IA, a conferência de cada resposta e o que gravar. Regras puras. */
export const AREAS = ["Todas as áreas", "Administração", "Agronomia", "Antropologia", "Arquitetura e Urbanismo", "Artes", "Astronomia", "Biofísica", "Biologia Geral", "Bioquímica", "Biotecnologia", "Botânica",
  "Ciência da Computação", "Ciência da Informação", "Ciência e Tecnologia de Alimentos", "Ciência Política", "Ciências Ambientais", "Comunicação", "Contabilidade", "Direito", "Ecologia", "Economia", "Educação", "Educação Física",
  "Enfermagem", "Engenharia Aeroespacial", "Engenharia Agrícola", "Engenharia Biomédica", "Engenharia Civil", "Engenharia de Energia", "Engenharia de Materiais e Metalúrgica", "Engenharia de Minas", "Engenharia de Produção",
  "Engenharia de Transportes", "Engenharia Elétrica", "Engenharia Mecânica", "Engenharia Naval e Oceânica", "Engenharia Química", "Engenharia Sanitária", "Ensino", "Farmácia", "Farmacologia", "Filosofia", "Física", "Fisiologia",
  "Fisioterapia e Terapia Ocupacional", "Fonoaudiologia", "Genética", "Geociências", "Geografia", "História", "Imunologia", "Interdisciplinar", "Letras", "Linguística", "Matemática", "Medicina", "Medicina Veterinária", "Microbiologia",
  "Morfologia", "Nutrição", "Oceanografia", "Odontologia", "Parasitologia", "Planejamento Urbano e Regional", "Probabilidade e Estatística", "Psicologia", "Química", "Recursos Florestais e Engenharia Florestal",
  "Recursos Pesqueiros e Engenharia de Pesca", "Relações Internacionais", "Saúde Coletiva", "Serviço Social", "Sociologia", "Teologia", "Turismo", "Zoologia", "Zootecnia"] as const;

const termo = z.string().trim().min(2).max(80);
const extras = { areas: z.array(z.string()).max(12), palavras_chave: z.array(termo).max(20), termos_proximos: z.array(termo).max(12) };
export type Campo = Field | keyof typeof extras;
const TEXTOS: Campo[] = ["objetivo", "quem_pode", "recursos", "contrapartida", "requisitos_ies"];
const SINTESE: Campo[] = ["resumo_tldr", "restricao_ies", "abrangencia", "valor_total_reais", "valor_tipo", "rodadas", "areas", "palavras_chave", "termos_proximos"];
export const CAMPOS: Campo[] = [...TEXTOS, ...SINTESE];
const ENUMS: Campo[] = ["restricao_ies", "abrangencia", "valor_tipo", "valor_total_reais"];
const LISTAS: Campo[] = ["areas", "palavras_chave", "termos_proximos"];
/** O edital sempre traz estes: "não consta" é tratado como falha de leitura, nunca como resposta. */
const SEMPRE_CONSTA: Campo[] = ["objetivo", "quem_pode", "resumo_tldr", "abrangencia", "areas", "palavras_chave", "termos_proximos"];

export type Estado = "preenchido" | "proposto" | "nao_consta" | "falhou";
export interface Resultado { estado: Estado; valor: string | string[] | Round[] | null; trecho: string | null; motivo: string | null }
export type Ficha = Record<string, unknown> & { status_curadoria?: string | null; verificado_em?: string | null };
export const NA_FILA = ["rascunho", "em_revisao"];

/** Campos vazios, ou cortados pelo coletor em ficha que ninguém verificou. O que a curadoria escreveu nunca é refeito. */
export function camposFaltantes(ficha: Ficha, rodadas: Round[], feitos: { campo: string; estado: string }[]): Campo[] {
  const resolvidos = new Set(feitos.filter(f => f.estado === "nao_consta" || f.estado === "proposto").map(f => f.campo));
  const refaz = NA_FILA.includes(ficha.status_curadoria ?? "") && !ficha.verificado_em;
  return CAMPOS.filter(c => {
    if (resolvidos.has(c)) return false;
    if (c === "rodadas") return !rodadas.some(r => r.prazo_fim || r.abertura);
    const v = ficha[c], s = fieldState(v, ENUMS.includes(c));
    return s.atual_vazio || (refaz && typeof v === "string" && /(\.\.\.|…)$/.test(v.trim()));
  });
}
/** Textos integrais e sínteses em pedidos separados: um texto longo não derruba os demais campos. */
export const dividir = (campos: Campo[]) => [campos.filter(c => TEXTOS.includes(c)), campos.filter(c => SINTESE.includes(c))].filter(g => g.length > 0);

const nula = (type: string) => ({ type: [type, "null"] });
function formatoValor(c: Campo) {
  if (c === "areas") return { anyOf: [{ type: "null" }, { type: "array", items: { type: "string", enum: AREAS } }] };
  if (LISTAS.includes(c)) return { anyOf: [{ type: "null" }, { type: "array", items: { type: "string" } }] };
  if (c === "rodadas") return { anyOf: [{ type: "null" }, { type: "array", items: { type: "object", additionalProperties: false, required: ["abertura", "prazo_fim", "resultado_em"],
    properties: { abertura: nula("string"), prazo_fim: nula("string"), resultado_em: nula("string") } } }] };
  return nula("string");
}
export function montarPedido(campos: Campo[]) {
  const system = `${SYSTEM_PROMPT}
Nesta tarefa, responda SOMENTE os campos: ${campos.join(", ")}. Para cada um, devolva {"valor", "trecho_origem", "consta"}.
"consta" é true quando o texto traz a informação e false quando você leu tudo e ela não está lá. Nunca use null com consta true.
O texto pode reunir mais de um documento, separados por linhas "===== DOCUMENTO". Retificação, prorrogação ou alteração prevalece sobre o texto original: use sempre a regra e a data vigentes. Diretriz de fundação estadual define quem pode participar e quanto recebe no estado; a chamada internacional define o tema e o prazo.
trecho_origem: uma única citação curta e contínua, até 200 caracteres, copiada literalmente, sem reticências.
Textos integrais: copie o item completo, sem cortar no meio e sem terminar em reticências.
resumo_tldr: cite o prazo vigente no formato dd/mm/aaaa.
restricao_ies: leia quem pode executar. Se só instituição pública ou privada sem fins lucrativos executa, use exclui_privadas_com_fins_lucrativos, mesmo que o edital não fale em "restrição". Use sem_restricao apenas quando o texto admite privada com fins lucrativos.
rodadas: hora de Brasília com fuso -03:00. Se o edital der só o dia do prazo final, use 23:59:59.
areas: de 1 a 6 áreas da lista permitida, as mais próximas dos temas do edital; "Todas as áreas" sozinha quando ele não limita.
palavras_chave: de 4 a 9 temas, com as palavras do próprio edital, em minúsculas, sem nomes de órgãos.
termos_proximos: de 2 a 5 temas parecidos que um pesquisador usaria e que não estejam em palavras_chave.`;
  return { system, format: { type: "json_schema", json_schema: { name: "operon_ficha", strict: true, schema: {
    type: "object", additionalProperties: false, required: campos,
    properties: Object.fromEntries(campos.map(c => [c, { type: "object", additionalProperties: false, required: ["valor", "trecho_origem", "consta"],
      properties: { valor: formatoValor(c), trecho_origem: nula("string"), consta: { type: "boolean" } } }])),
  } } } };
}

/** Compara sem depender de acento, aspas, hífen de fim de linha ou espaço, que mudam na leitura do PDF. Não aceita palavra trocada. */
export const comparavel = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f\u00ad]/g, "").toLowerCase().replace(/-\s*\n\s*/g, "").replace(/[^a-z0-9$%]+/g, "");
const cortado = (s: string) => /(\.\.\.|…)$/.test(s.trim());
const COMUNS = new Set("de da do das dos e a o que para em no na com por ou ao os as um uma the of and to in for is be".split(" "));
/** Alguns PDFs abrem bem na tela, mas entregam letras embaralhadas ou só o carimbo das páginas. Texto de verdade tem palavras de ligação. */
export function textoLegivel(texto: string) {
  const palavras = texto.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
  return palavras.length >= 150 && palavras.filter(p => COMUNS.has(p)).length / palavras.length >= 0.12;
}
/** "Todas as áreas" só vale quando o texto diz isso: a IA também a usa quando não sabe responder. */
const LIVRE = /(todas as|qualquer|quaisquer|diversas|diferentes) (grandes )?areas|areas do conhecimento/;
const falha = (motivo: string): Resultado => ({ estado: "falhou", valor: null, trecho: null, motivo });

export function conferirResposta(raw: string, fonte: string, campos: Campo[]): Record<string, Resultado> {
  let json: Record<string, unknown>;
  try { json = z.record(z.unknown()).parse(JSON.parse(raw.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "").trim())); }
  catch { throw new ExtractionError(422, "Resposta da IA não contém JSON válido."); }
  const base = comparavel(fonte), r: Record<string, Resultado> = {};
  const livre = LIVRE.test(fonte.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " "));
  for (const c of campos) {
    const p = z.object({ valor: z.unknown(), trecho_origem: z.string().nullish(), consta: z.boolean() }).safeParse(json[c]);
    if (!p.success) { r[c] = falha("A IA não respondeu este campo."); continue; }
    if (p.data.valor == null || (Array.isArray(p.data.valor) && !p.data.valor.length)) {
      r[c] = p.data.consta || SEMPRE_CONSTA.includes(c) ? falha("A IA não encontrou esta informação, que deveria constar.") : { estado: "nao_consta", valor: null, trecho: null, motivo: "O edital não informa." };
      continue;
    }
    if (c === "areas") {
      const validas = [...new Set((extras.areas.safeParse(p.data.valor).data ?? []).filter(a => (AREAS as readonly string[]).includes(a)))];
      const v = validas.includes("Todas as áreas") ? ["Todas as áreas"] : validas.slice(0, 6);
      r[c] = !v.length ? falha("Nenhuma área válida.") : v[0] === "Todas as áreas" && !livre ? falha("A IA respondeu todas as áreas, mas o edital não diz isso.")
        : { estado: "preenchido", valor: v, trecho: null, motivo: null };
      continue;
    }
    if (c === "palavras_chave" || c === "termos_proximos") {
      const lista = [...new Map((Array.isArray(p.data.valor) ? p.data.valor : []).filter((t): t is string => termo.safeParse(t).success).map(t => [comparavel(t), t.trim()])).entries()];
      // Palavra-chave precisa estar escrita no edital; termo próximo é classificação e não exige trecho.
      const v = lista.filter(([k]) => k && (c === "termos_proximos" || base.includes(k))).map(([, t]) => t).slice(0, c === "palavras_chave" ? 9 : 5);
      r[c] = v.length >= (c === "palavras_chave" ? 3 : 1) ? { estado: "preenchido", valor: v, trecho: null, motivo: null } : falha("Poucos termos encontrados no texto do edital.");
      continue;
    }
    const v = schemas[c].safeParse(p.data.valor);
    if (!v.success) { r[c] = falha("Valor fora do formato esperado."); continue; }
    if (typeof v.data === "string" && cortado(v.data)) { r[c] = falha("Texto cortado."); continue; }
    if (typeof v.data === "string" && /\[\s*(\.\.\.|…)\s*\]/.test(v.data)) { r[c] = falha("A IA pulou trechos do texto."); continue; }
    if (c === "restricao_ies" && v.data === "nao_informado") { r[c] = { estado: "nao_consta", valor: "nao_informado", trecho: null, motivo: "O edital não trata do tema." }; continue; }
    if (c === "valor_tipo" && v.data === "nao_informado") { r[c] = { estado: "nao_consta", valor: null, trecho: null, motivo: "O edital não informa valor." }; continue; }
    const trecho = p.data.trecho_origem?.trim().slice(0, 200) ?? "";
    const achado = comparavel(trecho).length >= 8 && base.includes(comparavel(trecho));
    if (!achado && c !== "resumo_tldr") { r[c] = falha("O trecho citado pela IA não está no edital."); continue; }
    // Data solta, como a do carimbo da página, não comprova prazo.
    if (c === "rodadas" && trecho.replace(/[\d/.:\-\s]|[aà]s|h/gi, "").length < 8) { r[c] = falha("A data citada não vem acompanhada do que ela significa."); continue; }
    r[c] = { estado: "preenchido", valor: v.data as Resultado["valor"], trecho: achado ? trecho : null, motivo: null };
  }
  // "Cada chamada", "cada proposta" ou "no mínimo": o número é de uma parte e não pode aparecer como total do edital.
  if (r.valor_total_reais?.estado === "preenchido" && r.valor_tipo?.valor !== "por_agencia" && valorParcial(r.valor_total_reais.trecho ?? "")) {
    r.valor_total_reais = falha("O valor citado é de uma parte do edital, não do total.");
    if (r.valor_tipo) r.valor_tipo = falha("O valor citado é de uma parte do edital, não do total.");
  }
  // A IA às vezes diz que não há valor quando o texto traz "valor global de R$": a leitura literal prevalece.
  if (r.valor_total_reais && r.valor_total_reais.estado !== "preenchido") {
    const lit = valorLiteral(fonte.replace(/\s+/g, " "));
    if (lit.valor_total_reais && lit.valor_tipo) {
      const trecho = lit.valor_total_reais.trecho_origem.slice(-200);
      r.valor_total_reais = { estado: "preenchido", valor: lit.valor_total_reais.valor as string, trecho, motivo: null };
      r.valor_tipo = { estado: "preenchido", valor: lit.valor_tipo.valor as string, trecho, motivo: null };
    }
  }
  return r;
}

/** O que muda na ficha. Só campo que faltava, só com valor conferido; total ou estimado exige valor (regra do banco). */
export function montarGravacao(resultados: Record<string, Resultado>, ficha: Ficha) {
  const campos: Record<string, unknown> = {};
  for (const [c, r] of Object.entries(resultados)) {
    if (c === "rodadas" || c.startsWith("valor_") || r.valor === null || r.estado === "falhou") continue;
    campos[c] = r.valor;
  }
  const valor = resultados.valor_total_reais?.estado === "preenchido" ? String(resultados.valor_total_reais.valor) : ficha.valor_total_reais ?? null;
  const tipo = resultados.valor_tipo?.estado === "preenchido" ? resultados.valor_tipo.valor : ficha.valor_tipo ?? null;
  // Valor sem tipo não é gravado: ninguém saberia se é o total da chamada ou o teto por projeto.
  if (valor !== null && tipo) { campos.valor_total_reais = valor; campos.valor_tipo = tipo; }
  else if (tipo === "por_agencia") campos.valor_tipo = tipo;
  const rodadas = resultados.rodadas?.estado === "preenchido" ? (resultados.rodadas.valor as Round[]).map((r, i) => ({ ...r, ordem: i + 1 })) : [];
  return { campos, rodadas };
}

export function juntarFontes(partes: { titulo: string; texto: string }[]) {
  const fonte = partes.length === 1 ? partes[0].texto : partes.map((p, i) => `===== DOCUMENTO ${i + 1}: ${p.titulo} =====\n${p.texto}`).join("\n\n");
  if (fonte.length > MAX_TEXT_CHARS) throw new ExtractionError(413, "Os documentos somados excedem o limite de 600 mil caracteres.");
  return fonte;
}

/** Chave do coletor, comparada em tempo constante. Sem segredo configurado, ou curto, a entrada fica fechada. */
export async function coletorAutorizado(recebida: string | null, segredo: string | undefined) {
  if (!recebida || !segredo || segredo.length < 32) return false;
  const h = async (s: string) => new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
  const [a, b] = await Promise.all([h(recebida), h(segredo)]);
  return a.reduce((d, x, i) => d | (x ^ b[i]), 0) === 0;
}
