import { z } from "npm:zod@3.25.76";
import { ExtractionError } from "./core.ts";

// The FINEP portal renders each call's document list in the browser, so the official page has no PDF link in its HTML.
export const FINEP_ORIGIN = "https://www.finep.gov.br";
const FALHA = "Não foi possível consultar a lista de documentos no site da FINEP. Tente novamente mais tarde.";

export function finepChamadaId(input: string): string | null {
  let url: URL;
  try { url = new URL(input); } catch { return null; }
  const host = url.hostname.toLowerCase();
  if (url.protocol !== "https:" || (host !== "www.finep.gov.br" && host !== "finep.gov.br")) return null;
  const last = url.pathname.split("/").filter(Boolean).pop() ?? "";
  return /^\d{1,12}$/.test(last) ? last : null;
}

// The page publishes the read-only client its own visitors use; it is read at run time because the site may rotate it.
export function finepCredenciais(html: string) {
  const id = /CLIENT_ID\s*=\s*['"]([\w.-]{1,80})['"]/.exec(html)?.[1];
  const secret = /CLIENT_SECRET\s*=\s*['"]([\w.-]{1,120})['"]/.exec(html)?.[1];
  return id && secret ? { id, secret } : null;
}

const arquivo = z.object({ name: z.string().nullish(), link: z.object({ href: z.string().nullish() }).nullish() }).nullish();
const DocumentosSchema = z.object({ items: z.array(z.object({
  legenda: z.string().nullish(), dataDePublicacao: z.string().nullish(), dateCreated: z.string().nullish(), documentoProprietario: arquivo,
})).max(500) });
export type DocumentoFinep = z.infer<typeof DocumentosSchema>["items"][number];

const PRINCIPAL = /\b(edital|regulamento|carta[\s-]convite|chamada|sele[cç][aã]o p[uú]blica|documento rerratificado)\b/i;
const SECUNDARIO = /\b(anexo|aviso|comuni[cd]ado|resultado|faq|perguntas|instru[cç]|ebook|telas|formul[aá]rio|roteiro|nota explicativa|guia|errata|minuta d[eo] (contrato|conv[eê]nio|termo))/i;

// The newest main text wins: a re-ratified edital replaces the original rules, while notices and annexes never do.
export function escolherEditalFinep(items: DocumentoFinep[]): string | null {
  const candidatos = items.flatMap(item => {
    const href = item.documentoProprietario?.link?.href;
    const nome = item.documentoProprietario?.name ?? "";
    const legenda = item.legenda ?? nome;
    if (!href || !/\.pdf$/i.test(nome.trim()) || !PRINCIPAL.test(legenda) || SECUNDARIO.test(legenda)) return [];
    const data = Date.parse(item.dataDePublicacao ?? item.dateCreated ?? "");
    return [{ href, data: Number.isNaN(data) ? 0 : data }];
  });
  if (!candidatos.length) return null;
  candidatos.sort((a, b) => b.data - a.data);
  try { return new URL(candidatos[0].href, FINEP_ORIGIN).href; } catch { return null; }
}

export type FinepRequest = (path: string, init?: RequestInit) => Promise<Response>;
export async function resolverPDFFinep(id: string, request: FinepRequest): Promise<string> {
  const credenciais = finepCredenciais(await (await request(`/l/${id}`, { headers: { Accept: "text/html" } })).text());
  if (!credenciais) throw new ExtractionError(422, FALHA);
  let token: unknown;
  try {
    token = (await (await request("/o/oauth2/token", {
      method: "POST", body: "grant_type=client_credentials",
      headers: { "Content-Type": "application/x-www-form-urlencoded", Authorization: `Basic ${btoa(`${credenciais.id}:${credenciais.secret}`)}` },
    })).json())?.access_token;
  } catch (e) { if (e instanceof ExtractionError) throw e; throw new ExtractionError(422, FALHA); }
  if (typeof token !== "string" || !token) throw new ExtractionError(422, FALHA);
  let lista: unknown;
  try {
    lista = await (await request(`/o/c/chamadapublicas/${id}/documentos?pageSize=500`, { headers: { Accept: "application/json", Authorization: `Bearer ${token}` } })).json();
  } catch (e) { if (e instanceof ExtractionError) throw e; throw new ExtractionError(422, FALHA); }
  const parsed = DocumentosSchema.safeParse(lista);
  if (!parsed.success) throw new ExtractionError(422, FALHA);
  const pdf = escolherEditalFinep(parsed.data.items);
  if (!pdf) throw new ExtractionError(422, "A página da FINEP não lista um PDF de edital ou regulamento para esta chamada.");
  return pdf;
}
