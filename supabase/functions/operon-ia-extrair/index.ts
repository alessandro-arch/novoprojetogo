import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3.25.76";
import { BodySchema, DEFAULT_MODEL, FALLBACK_MODEL, MAX_PDF_BYTES, ExtractionError, callOpenRouter,
  requireCurator, collectPDFText, generateWithFallback, eligibleProposals, publicIP, trustedPDFUrl, type Proposals } from "./core.ts";
import { escolherDocumentos, type Documento } from "./documentos.ts";
import { camposFaltantes, coletorAutorizado, conferirResposta, dividir, juntarFontes, montarGravacao, montarPedido, NA_FILA, textoLegivel, type Ficha, type Resultado } from "./preencher.ts";
import { FINEP_ORIGIN, finepChamadaId, resolverPDFFinep, type FinepRequest } from "./finep.ts";

const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
async function assertPublicHost(hostname: string) {
  const addresses = (await Promise.all(["A", "AAAA"].map(type => Deno.resolveDns(hostname, type as "A" | "AAAA").catch(() => [])))).flat();
  if (!addresses.length || addresses.some(ip => !publicIP(ip))) throw new ExtractionError(400, "Endereço do PDF indisponível ou não permitido.");
}
// Fixed official origin, no redirects: the paths come from the call id only.
const finepRequest: FinepRequest = async (path, init = {}) => {
  const target = new URL(path, FINEP_ORIGIN);
  if (target.origin !== FINEP_ORIGIN) throw new ExtractionError(400, "Endereço da FINEP não permitido.");
  await assertPublicHost(target.hostname);
  let response: Response;
  try { response = await fetch(target, { ...init, redirect: "manual", signal: AbortSignal.timeout(20_000) }); }
  catch { throw new ExtractionError(422, "O site da FINEP não respondeu. Tente novamente mais tarde."); }
  if (!response.ok) { await response.body?.cancel(); throw new ExtractionError(422, "Não foi possível consultar a lista de documentos no site da FINEP. Tente novamente mais tarde."); }
  return response;
};
async function downloadPDF(input: string): Promise<Uint8Array> {
  let url = trustedPDFUrl(input);
  for (let redirects = 0; redirects <= 4; redirects++) {
    await assertPublicHost(url.hostname);
    const response = await fetch(url, { redirect: "manual", signal: AbortSignal.timeout(25_000), headers: { Accept: "application/pdf" } });
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      await response.body?.cancel();
      if (!location) throw new ExtractionError(422, "Redirecionamento do PDF inválido.");
      url = trustedPDFUrl(new URL(location, url).href);
      continue;
    }
    if (!response.ok) { await response.body?.cancel(); throw new ExtractionError(422, "Não foi possível baixar o PDF oficial."); }
    if (Number(response.headers.get("content-length")) > MAX_PDF_BYTES) { await response.body?.cancel(); throw new ExtractionError(413, "PDF excede o limite de 15 MB."); }
    if (!response.body) throw new ExtractionError(422, "PDF vazio.");
    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let size = 0;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.length;
        if (size > MAX_PDF_BYTES) throw new ExtractionError(413, "PDF excede o limite de 15 MB.");
        chunks.push(value);
      }
    } finally { await reader.cancel().catch(() => {}); reader.releaseLock(); }
    const bytes = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
    if (!new TextDecoder().decode(bytes.slice(0, 1024)).includes("%PDF-")) throw new ExtractionError(422, "O link oficial não contém um PDF. Cadastre o documento principal do edital.");
    return bytes;
  }
  throw new ExtractionError(422, "O link do PDF tem redirecionamentos demais.");
}

Deno.serve(async req => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Método não permitido." }, 405);
  try {
    const url = Deno.env.get("SUPABASE_URL");
    const anon = Deno.env.get("SUPABASE_ANON_KEY");
    if (!url || !anon) throw new ExtractionError(503, "Serviço temporariamente indisponível.");
    const authorization = req.headers.get("Authorization");
    const sessao = createClient(url, anon, { global: { headers: { Authorization: authorization ?? "" } }, auth: { persistSession: false } });
    // O coletor entra só para preencher fichas depois da coleta; a tela continua exigindo sessão de curador.
    const chaveColetor = req.headers.get("x-operon-coletor");
    const coletor = await coletorAutorizado(chaveColetor, Deno.env.get("OPERON_COLETOR_SEGREDO"));
    if (chaveColetor && !coletor) throw new ExtractionError(401, "Chave do coletor inválida.");
    if (!coletor) await requireCurator(authorization, async token => {
      const { data, error } = await sessao.auth.getClaims(token);
      return !error && Boolean(data?.claims?.sub);
    }, async () => {
      const { data, error } = await sessao.rpc("oe_is_curador");
      return !error && data === true;
    });
    const servico = coletor ? Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") : undefined;
    if (coletor && !servico) throw new ExtractionError(503, "Serviço temporariamente indisponível.");
    const client = servico ? createClient(url, servico, { auth: { persistSession: false } }) : sessao;
    let body: unknown;
    try { body = await req.json(); } catch { throw new ExtractionError(400, "Informe edital_id e sobrescrever em JSON."); }
    const parsed = BodySchema.safeParse(body);
    if (!parsed.success) throw new ExtractionError(400, "edital_id deve ser um UUID e sobrescrever deve ser booleano.");
    const { edital_id, sobrescrever, etapa, pagina, documento_id } = parsed.data;
    if (coletor && !etapa) throw new ExtractionError(403, "O coletor só pode preencher fichas.");
    const [edital, document, rounds] = await Promise.all([
      client.from("oe_edital").select("resumo_tldr,objetivo,quem_pode,recursos,contrapartida,restricao_ies,requisitos_ies,abrangencia,valor_total_reais,valor_tipo,url_oficial,ano,status_curadoria,verificado_em,updated_at" + (etapa === "preencher" ? ",areas,palavras_chave,termos_proximos" : "")).eq("id", edital_id).maybeSingle(),
      client.from("oe_documento").select("id,url,tipo,rotulo,formato,categoria,versao,publicado_em,substituido").eq("edital_id", edital_id).eq("substituido", false).limit(500),
      client.from("oe_rodada").select("abertura,prazo_fim,resultado_em").eq("edital_id", edital_id),
    ]);
    if (edital.error || document.error || rounds.error) throw new ExtractionError(500, "Não foi possível consultar o edital.");
    if (!edital.data) throw new ExtractionError(404, "Edital não encontrado.");
    const ficha = edital.data as unknown as Ficha & { url_oficial: string | null; ano: number | null; updated_at: string };
    const documentos = (document.data ?? []) as Documento[];
    const escolhidos = escolherDocumentos(documentos, ficha.ano);
    if (etapa === "extrair_pdf" && documento_id && !escolhidos.some(x => x.documento.id === documento_id)) throw new ExtractionError(400, "Documento não pertence a este edital.");
    let pdfUrl = (documento_id ? escolhidos.find(x => x.documento.id === documento_id) : escolhidos[0])?.documento.url || ficha.url_oficial;
    if (!pdfUrl) throw new ExtractionError(422, "Edital sem documento principal ou link oficial.");
    const chamadaFinep = finepChamadaId(pdfUrl);
    if (chamadaFinep) pdfUrl = await resolverPDFFinep(chamadaFinep, finepRequest);
    if (etapa === "extrair_pdf") {
      const { extractPDFBatch } = await import("./pdf.ts");
      return json(await extractPDFBatch(await downloadPDF(pdfUrl), pagina));
    }
    const apiKey = Deno.env.get("OPENROUTER_API_KEY");
    if (!apiKey) throw new ExtractionError(503, "Configure OPENROUTER_API_KEY nos segredos do projeto.");
    const baseUrl = Deno.env.get("OPENROUTER_BASE_URL") || "https://openrouter.ai/api/v1";
    const base = new URL(baseUrl);
    if (base.protocol !== "https:" || base.hostname !== "openrouter.ai" || base.username || base.password || (base.port && base.port !== "443")) throw new ExtractionError(503, "OPENROUTER_BASE_URL deve apontar para o OpenRouter oficial via HTTPS.");
    const models: [string, string] = [Deno.env.get("OPENROUTER_MODEL") || DEFAULT_MODEL, Deno.env.get("OPENROUTER_MODEL_FALLBACK") || FALLBACK_MODEL];
    let usedModel = models[0];
    // Self-invocations have independent CPU budgets. Every batch repeats JWT, curator and URL checks.
    const ler = (documento?: string) => collectPDFText(async start => {
      const response = await fetch(`${url}/functions/v1/operon-ia-extrair`, {
        method: "POST", headers: { Authorization: authorization ?? `Bearer ${anon}`, apikey: anon, "Content-Type": "application/json", ...(coletor ? { "x-operon-coletor": chaveColetor! } : {}) },
        body: JSON.stringify({ edital_id, etapa: "extrair_pdf", pagina: start, ...(documento ? { documento_id: documento } : {}) }), signal: AbortSignal.timeout(40_000),
      });
      const data = await response.json();
      if (!response.ok) throw new ExtractionError(response.status === 546 ? 422 : response.status,
        response.status === 546 ? "Este PDF exige processamento acima do limite por página. Não foi possível concluir a leitura." :
          typeof data.error === "string" ? data.error : "Não foi possível concluir a leitura do PDF oficial.");
      return data;
    });
    if (etapa === "preencher") {
      const feitos = await client.from("oe_preenchimento").select("campo,estado").eq("edital_id", edital_id);
      if (feitos.error) throw new ExtractionError(503, "O preenchimento automático ainda não foi ativado no banco.");
      // sobrescrever aqui só reabre o que ficou "não consta" ou proposto, para quando sai uma retificação; texto da ficha nunca é trocado.
      const faltam = camposFaltantes(ficha, rounds.data ?? [], sobrescrever ? [] : feitos.data ?? []);
      if (!faltam.length) return json({ campos: {}, faltam: [], documentos: 0, avisos: [] });
      const avisos: string[] = [];
      let semRetificacao = false;
      // Finep publica a lista de arquivos por consulta própria: vale o edital que ela aponta como vigente.
      const alvos = chamadaFinep || !escolhidos.length ? [{ id: undefined, titulo: "Edital" }]
        : escolhidos.map(x => ({ id: x.documento.id as string | undefined, titulo: `${x.papel} ${x.documento.rotulo?.slice(0, 120) ?? ""}`.trim() }));
      const lidos = await Promise.all(alvos.map(async (alvo, i) => {
        try {
          const texto = await ler(alvo.id);
          if (!textoLegivel(texto)) throw new ExtractionError(422, "O PDF abre na tela, mas o texto dele chega embaralhado ou vazio. Preencha esta ficha à mão.");
          return { titulo: alvo.titulo, texto };
        }
        catch (e) { if (i === 0) throw e; avisos.push(`Documento não lido: ${alvo.titulo}.`); if (alvo.titulo.startsWith("retificacao")) semRetificacao = true; return null; }
      }));
      const partes = lidos.filter((x): x is { titulo: string; texto: string } => x !== null);
      const fonte = juntarFontes(partes);
      const resultados: Record<string, Resultado> = {};
      let ultimoErro: unknown = null;
      await Promise.all(dividir(faltam).map(async grupo => {
        try { Object.assign(resultados, conferirResposta(await callOpenRouter(fonte, models[0], baseUrl, apiKey, fetch, montarPedido(grupo)), fonte, grupo)); }
        catch (e) {
          ultimoErro = e;
          const motivo = e instanceof ExtractionError ? e.message : "Falha no serviço de IA.";
          for (const c of grupo) resultados[c] = { estado: "falhou", valor: null, trecho: null, motivo };
        }
      }));
      if (ultimoErro instanceof ExtractionError && ultimoErro.status === 429) throw ultimoErro;
      // Sem ler a retificação, a data do edital original pode estar vencida: melhor pedir conferência do que gravar.
      if (semRetificacao && resultados.rodadas?.estado === "preenchido") resultados.rodadas = { estado: "falhou", valor: null, trecho: null, motivo: "Há uma retificação que não pôde ser lida. Confira o prazo." };
      const naFila = NA_FILA.includes(ficha.status_curadoria ?? "");
      const { campos, rodadas } = montarGravacao(resultados, ficha);
      if (naFila) {
        // Só grava se ninguém mexeu na ficha durante a leitura.
        if (Object.keys(campos).length) {
          const { data, error } = await client.from("oe_edital").update({ ...campos, ...(campos.resumo_tldr ? { resumo_tldr_atualizado_em: new Date().toISOString() } : {}) })
            .eq("id", edital_id).eq("updated_at", ficha.updated_at).in("status_curadoria", NA_FILA).select("id");
          if (error) throw new ExtractionError(500, "Não foi possível gravar a ficha.");
          if (!data?.length) throw new ExtractionError(409, "A ficha foi alterada durante a leitura. Tente de novo.");
        }
        if (rodadas.length) {
          const { error } = await client.from("oe_rodada").insert(rodadas.map(r => ({ ...r, edital_id })));
          if (error) resultados.rodadas = { estado: "falhou", valor: null, trecho: null, motivo: "Não foi possível gravar as datas." };
        }
      } else {
        // Edital já no ar nunca muda sozinho: a resposta fica proposta até a homologação.
        for (const r of Object.values(resultados)) if (r.estado === "preenchido") r.estado = "proposto";
      }
      const agora = new Date().toISOString();
      const { error } = await client.from("oe_preenchimento").upsert(Object.entries(resultados).map(([campo, r]) => ({
        edital_id, campo, estado: r.estado, valor: r.valor, trecho: r.trecho, motivo: r.motivo, modelo: models[0], atualizado_em: agora,
      })), { onConflict: "edital_id,campo" });
      if (error) throw new ExtractionError(500, "Não foi possível registrar o preenchimento.");
      return json({ campos: Object.fromEntries(Object.entries(resultados).map(([c, r]) => [c, r.estado])),
        faltam: Object.entries(resultados).filter(([, r]) => r.estado === "falhou").map(([c]) => c), documentos: partes.length, avisos });
    }
    const source = await ler();
      const generated = await generateWithFallback(source, models,
        model => callOpenRouter(source, model, baseUrl, apiKey),
        (model, status) => console.warn(JSON.stringify({ event: "operon_ia_attempt_failed", model, status })));
      usedModel = generated.modelo;
    const proposals = generated.propostas;

    let quota: { used: number; limit: number; remaining: number } | null = null;
    try {
      const response = await fetch("https://openrouter.ai/api/v1/key", { headers: { Authorization: `Bearer ${apiKey}` }, signal: AbortSignal.timeout(5000) });
      if (response.ok) {
        const data = await response.json();
        const parsedQuota = z.object({ used: z.number().int().nonnegative(), limit: z.number().int().nonnegative(), remaining: z.number().int().nonnegative() }).safeParse(data.data?.free_model_daily_requests);
        if (parsedQuota.success) quota = parsedQuota.data;
      } else await response.body?.cancel();
    } catch { /* Quota is optional; never expose the key endpoint's response. */ }
    const current = { ...ficha, rodadas: (rounds.data ?? []).filter(r => r.abertura || r.prazo_fim || r.resultado_em) };
    return json({ propostas: eligibleProposals(proposals as Proposals, current, sobrescrever), modelo: usedModel, free_model_daily_requests: quota });
  } catch (e) {
    // Deliberately no document/provider payload or credentials in logs or error responses.
    return json({ error: e instanceof ExtractionError ? e.message : "Não foi possível gerar sugestões. Tente novamente mais tarde." }, e instanceof ExtractionError ? e.status : 500);
  }
});