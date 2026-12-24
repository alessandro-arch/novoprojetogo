import { assertEquals, assertRejects } from "jsr:@std/assert@1";
import { escolherEditalFinep, finepChamadaId, finepCredenciais, resolverPDFFinep } from "./finep.ts";

const doc = (legenda: string, name: string, data: string, href = `/documents/1/${encodeURIComponent(name)}`) =>
  ({ legenda, dataDePublicacao: data, documentoProprietario: { name, link: { href } } });

Deno.test("reconhece somente páginas de chamada da FINEP", () => {
  assertEquals(finepChamadaId("https://www.finep.gov.br/l/1336861"), "1336861");
  assertEquals(finepChamadaId("https://www.finep.gov.br/chamadas-publicas"), null);
  assertEquals(finepChamadaId("http://www.finep.gov.br/l/1336861"), null);
  assertEquals(finepChamadaId("https://www.finep.gov.br.exemplo.com/l/1336861"), null);
  assertEquals(finepChamadaId("https://www.gov.br/cnpq/chamada/12"), null);
});

Deno.test("lê da página o cliente de leitura publicado pelo site", () => {
  assertEquals(finepCredenciais("const CLIENT_ID = 'abc'; const CLIENT_SECRET = 'xyz';"), { id: "abc", secret: "xyz" });
  assertEquals(finepCredenciais("<html>sem script</html>"), null);
});

Deno.test("escolhe o texto principal mais recente e ignora anexos, avisos e resultados", () => {
  assertEquals(escolherEditalFinep([
    doc("Edital", "edital.pdf", "2026-03-25T00:00:00.000Z"),
    doc("Anexo 1 – Minuta Padrão de Convênio", "anexo1.pdf", "2026-03-25T00:00:00.000Z"),
    doc("Rerratificação - Edital rerratificado", "rerrat.pdf", "2026-05-29T00:00:00.000Z"),
    doc("Comunicado de rerratificação", "comunicado.pdf", "2026-08-17T00:00:00.000Z"),
    doc("Rerratificação do anexo 1 - Minuta Padrão de Convênio", "anexo1b.pdf", "2026-09-01T00:00:00.000Z"),
    doc("Resultado Final", "resultado.pdf", "2026-11-17T00:00:00.000Z"),
  ]), "https://www.finep.gov.br/documents/1/rerrat.pdf");
  assertEquals(escolherEditalFinep([
    doc("Regulamento", "reg.pdf", "2026-02-06T00:00:00.000Z"),
    doc("Aviso – 2ª Rerratificação do Regulamento", "aviso.pdf", "2026-08-28T00:00:00.000Z"),
    doc("FAQ - Perguntas frequentes", "faq.pdf", "2026-09-12T00:00:00.000Z"),
  ]), "https://www.finep.gov.br/documents/1/reg.pdf");
});

Deno.test("não escolhe arquivo que não seja PDF nem inventa documento", () => {
  assertEquals(escolherEditalFinep([doc("1ª Retificação do Edital", "ret.docx", "2026-07-13T00:00:00.000Z"), doc("Roteiro", "", "2026-04-09T00:00:00.000Z", "")]), null);
  assertEquals(escolherEditalFinep([]), null);
});

Deno.test("resolve o PDF pela lista oficial e falha com clareza quando não há edital", async () => {
  const chamadas: string[] = [];
  const request = (items: unknown[]) => (path: string) => {
    chamadas.push(path);
    if (path.startsWith("/l/")) return Promise.resolve(new Response("CLIENT_ID = 'a'; CLIENT_SECRET = 'b';"));
    if (path === "/o/oauth2/token") return Promise.resolve(Response.json({ access_token: "t" }));
    return Promise.resolve(Response.json({ items }));
  };
  assertEquals(await resolverPDFFinep("42", request([doc("Edital", "e.pdf", "2026-01-01T00:00:00.000Z")])), "https://www.finep.gov.br/documents/1/e.pdf");
  assertEquals(chamadas, ["/l/42", "/o/oauth2/token", "/o/c/chamadapublicas/42/documentos?pageSize=500"]);
  await assertRejects(() => resolverPDFFinep("42", request([doc("Resultado final", "r.pdf", "2026-01-01T00:00:00.000Z")])), Error, "não lista um PDF");
  await assertRejects(() => resolverPDFFinep("42", () => Promise.resolve(new Response("<html></html>"))), Error, "lista de documentos");
});
