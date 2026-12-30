import { escolherDocumentos, papelDoDocumento, type Documento } from "./documentos.ts";
import { AREAS, camposFaltantes, CAMPOS, coletorAutorizado, conferirResposta, dividir, juntarFontes, montarGravacao, montarPedido, textoLegivel, type Campo, type Resultado } from "./preencher.ts";
import { BodySchema, callOpenRouter } from "./core.ts";
const assert = (v: unknown, m = "Assertion failed") => { if (!v) throw new Error(m); };
const doc = (nome: string, extra: Partial<Documento> = {}): Documento => ({ id: nome, url: `https://fapes.es.gov.br/media/Editais/${nome}`, tipo: "edital", rotulo: nome, formato: "pdf", categoria: null, versao: 1, publicado_em: "2026-09-25", substituido: false, ...extra });
const nomes = (d: Documento[], ano = 2026) => escolherDocumentos(d, ano).map(x => `${x.papel}:${x.documento.id}`).join("|");

Deno.test("chamada internacional: lê a chamada e a diretriz, nunca modelo, termo ou aviso", () => {
  assert(nomes([doc("termo_de_adesao_biodiversa-2026.pdf"), doc("2-checklist_applicants-biodiversa-_2026.pdf"), doc("4-politica-de-confidencialidade_biodiversa-_2026.pdf"), doc("divulgacao_site_biodiversa-_2026.pdf"),
    doc("diretrizes-biodiversa-2026.pdf"), doc("1-announcement-opportunity-biodiversa-_2026.pdf"), doc("6-modelo-para-pre-proposta_biodiversa-_2026.docx", { formato: "docx" })])
    === "principal:1-announcement-opportunity-biodiversa-_2026.pdf|diretriz:diretrizes-biodiversa-2026.pdf");
});
Deno.test("CAPES: ignora modelo e edital de edições passadas e inclui a prorrogação", () => {
  const capes = (arquivo: string, extra: Partial<Documento> = {}) => doc(arquivo, { url: `https://www.gov.br/capes/pt-br/centrais-de-conteudo/${arquivo}/@@display-file/file`, publicado_em: null, ...extra });
  assert(nomes([capes("2408455_Modelo_de_Projeto.pdf", { formato: "doc", rotulo: "Modelo de Projeto do Edital nº 16/2024" }), capes("edital-n-47-2017-doutorado-sanduiche-2017-2018-pdf", { formato: "doc" }),
    capes("edital_2850525_edital_n__17_2026.pdf", { rotulo: "Edital nº 17/2026" }), capes("edital_2951526_prorrogacao.pdf", { tipo: "retificacao", rotulo: "Prorrogação" })])
    === "principal:edital_2850525_edital_n__17_2026.pdf|retificacao:edital_2951526_prorrogacao.pdf");
});
Deno.test("edital classificado como adendo pelo coletor ainda é encontrado; mesmo arquivo com outro ?v= entra uma vez", () => {
  const e = doc("edital-fapes-no-32-2026-profix.pdf", { tipo: "adendo" });
  assert(nomes([e, { ...e, id: "copia", url: `${e.url}?v=2` }]).split("|").length === 1);
  assert(papelDoDocumento(doc("Edital.pdf", { tipo: "resultado_final" }), 2026) === null);
  assert(papelDoDocumento(doc("Edital.pdf", { substituido: true }), 2026) === null);
});

const fonte = "1. OBJETIVO\nApoiar projetos em saúde do solo e bioin-\nsumos. 2. PROPONENTE Doutor vinculado a ICT pública ou privada sem fins lucrativos. 3. PRAZO: 24/02/2027. Valor global de R$ 5.000.000,00. Áreas de ecologia.";
const r = (valor: unknown, trecho_origem: string | null = null, consta = true) => ({ valor, trecho_origem, consta });
const conferir = (o: Record<string, unknown>) => conferirResposta(JSON.stringify(o), fonte, Object.keys(o) as Campo[]);

Deno.test("trecho é conferido sem depender de acento ou hífen de linha, mas palavra trocada é recusada", () => {
  assert(conferir({ objetivo: r("Apoiar projetos.", "Apoiar projetos em saude do solo e bioinsumos") }).objetivo.estado === "preenchido");
  assert(conferir({ objetivo: r("Apoiar projetos.", "Apoiar programas em saúde do solo") }).objetivo.estado === "falhou");
  assert(conferir({ quem_pode: r("Doutor vinculado...", "Doutor vinculado a ICT pública") }).quem_pode.motivo === "Texto cortado.");
});
Deno.test("palavra-chave que não está no edital sai; área fora da lista sai", () => {
  const x = conferir({ palavras_chave: r(["saúde do solo", "Bioinsumos", "ecologia", "inteligência artificial"]), areas: r(["Ecologia", "Agroecologia"]), termos_proximos: r(["microbiologia"]) });
  assert(JSON.stringify(x.palavras_chave.valor) === '["saúde do solo","Bioinsumos","ecologia"]');
  assert(JSON.stringify(x.areas.valor) === '["Ecologia"]' && x.termos_proximos.estado === "preenchido");
  assert(conferir({ palavras_chave: r(["robótica", "defesa"]) }).palavras_chave.estado === "falhou");
});
Deno.test("ausência é diferente de falha: contrapartida pode não constar, objetivo não", () => {
  const x = conferir({ contrapartida: r(null, null, false), objetivo: r(null, null, false), recursos: r(null) });
  assert(x.contrapartida.estado === "nao_consta" && x.objetivo.estado === "falhou" && x.recursos.estado === "falhou");
});
Deno.test("só pede o que falta; ficha verificada nunca é refeita; proposta pendente não é repetida", () => {
  const cheia = Object.fromEntries(CAMPOS.map(c => [c, "Texto completo e suficientemente longo."]));
  const prazo = [{ abertura: null, prazo_fim: "2027-01-01T00:00:00Z", resultado_em: null }];
  assert(camposFaltantes({ ...cheia, status_curadoria: "rascunho" }, prazo, []).length === 0);
  assert(camposFaltantes({ ...cheia, objetivo: "Cortado...", status_curadoria: "rascunho", verificado_em: null }, prazo, []).join() === "objetivo");
  assert(camposFaltantes({ ...cheia, objetivo: "Cortado...", status_curadoria: "publicado", verificado_em: "2026-12-01" }, prazo, []).length === 0);
  assert(camposFaltantes({ ...cheia, areas: [], status_curadoria: "publicado" }, [], [{ campo: "areas", estado: "proposto" }]).join() === "rodadas");
  assert(dividir(CAMPOS).length === 2 && dividir(["areas"]).length === 1);
});
Deno.test("gravação: valor sem tipo não entra e campo com falha nunca é gravado", () => {
  const ok = (valor: Resultado["valor"]): Resultado => ({ estado: "preenchido", valor, trecho: null, motivo: null });
  const g = montarGravacao({ valor_total_reais: ok("5000000.00"), objetivo: { estado: "falhou", valor: null, trecho: null, motivo: "x" }, areas: ok(["Ecologia"]) }, {});
  assert(JSON.stringify(g.campos) === '{"areas":["Ecologia"]}');
  const h = montarGravacao({ valor_total_reais: ok("5000000.00"), valor_tipo: ok("total"), rodadas: ok([{ abertura: null, prazo_fim: "2027-02-24T23:59:59-03:00", resultado_em: null }]) }, {});
  assert(h.campos.valor_tipo === "total" && h.rodadas[0].ordem === 1);
});
Deno.test("pedido usa só os campos que faltam e chega à IA", async () => {
  const p = montarPedido(["areas"]);
  let corpo = "";
  await callOpenRouter("texto", "m", "https://openrouter.ai/api/v1", "k", (async (_u: unknown, i: RequestInit) => { corpo = String(i.body); return new Response(JSON.stringify({ choices: [{ message: { content: "{}" } }] })); }) as typeof fetch, p);
  const enviado = JSON.parse(corpo);
  assert(enviado.response_format.json_schema.schema.required.join() === "areas" && enviado.messages[0].content.includes("SOMENTE os campos: areas."));
  assert(JSON.stringify(enviado).includes(AREAS[1]) && juntarFontes([{ titulo: "a", texto: "x" }]) === "x");
});
Deno.test("chave do coletor: fechada sem segredo, com segredo curto ou valor errado", async () => {
  const s = "a".repeat(32);
  assert(await coletorAutorizado(s, s));
  for (const [a, b] of [[null, s], [s, undefined], ["abc", "abc"], ["b".repeat(32), s]] as const) assert(!await coletorAutorizado(a, b));
  const id = "138515d7-5e56-4932-93f8-bfde58e54462";
  assert(BodySchema.safeParse({ edital_id: id, etapa: "preencher" }).success && !BodySchema.safeParse({ edital_id: id, etapa: "publicar" }).success);
});
Deno.test("texto embaralhado ou só com carimbo é recusado antes de chegar à IA; português e inglês passam", () => {
  const carimbo = "2026-29NL66 - E-DOCS - DOCUMENTO ORIGINAL 30/12/2026 11:11 PÁGINA 1 / 83 ".repeat(83);
  const embaralhado = "Rgxjw kdqpb zmtwv hfyen qosla bvtkr xwpzj ".repeat(200);
  assert(!textoLegivel(carimbo) && !textoLegivel(embaralhado) && !textoLegivel(""));
  assert(textoLegivel("A presente chamada tem por objetivo apoiar projetos de pesquisa em saúde do solo para o desenvolvimento do país. ".repeat(20)));
  assert(textoLegivel("The call supports research projects in the field of raw materials and the circular economy. ".repeat(20)));
});
Deno.test("valor que a IA disse não constar é recuperado do texto literal", () => {
  const f = "4.1. As propostas aprovadas serão financiadas com recursos no valor global de R$ 150.900.000,00 (cento e cinquenta milhões), oriundos do FNDCT.";
  const x = conferirResposta(JSON.stringify({ valor_total_reais: r(null, null, false), valor_tipo: r(null, null, false) }), f, ["valor_total_reais", "valor_tipo"]);
  assert(x.valor_total_reais.valor === "150900000.00" && x.valor_tipo.valor === "total" && f.includes(x.valor_total_reais.trecho!));
});
Deno.test("todas as áreas exige apoio no texto; data de carimbo não vira prazo; texto com trecho pulado é recusado", () => {
  assert(conferir({ areas: r(["Todas as áreas"]) }).areas.estado === "falhou");
  assert(conferirResposta(JSON.stringify({ areas: r(["Todas as áreas"]) }), "Projetos em todas as áreas do conhecimento.", ["areas"]).areas.estado === "preenchido");
  const rodada = [{ abertura: null, prazo_fim: "2027-02-24T23:59:59-03:00", resultado_em: null }];
  assert(conferir({ rodadas: r(rodada, "24/02/2027") }).rodadas.estado === "falhou" && conferir({ rodadas: r(rodada, "PRAZO: 24/02/2027") }).rodadas.estado === "falhou");
  assert(conferirResposta(JSON.stringify({ rodadas: r(rodada, "Data limite para submissão 24/02/2027") }), "Data limite para submissão: 24/02/2027", ["rodadas"]).rodadas.estado === "preenchido");
  assert(conferir({ recursos: r("Item a; [...] item b.", "Valor global de R$ 5.000.000,00") }).recursos.estado === "falhou");
});
Deno.test("valor de cada proposta ou de cada chamada nunca vira o total do edital", () => {
  const campos: ("valor_total_reais" | "valor_tipo")[] = ["valor_total_reais", "valor_tipo"];
  const vazio = JSON.stringify({ valor_total_reais: r(null, null, false), valor_tipo: r(null, null, false) });
  const minimo = "O valor total solicitado à Finep em cada proposta deverá se enquadrar no mínimo de R$ 5.000.000,00 e no máximo de R$ 15.000.000,00.";
  assert(conferirResposta(vazio, minimo, campos).valor_total_reais.estado === "nao_consta");
  const limite = "No âmbito desta Seleção Pública serão comprometidos recursos não reembolsáveis do FNDCT até o limite de R$ 120.000.000,00.";
  const achado = conferirResposta(vazio, `${minimo} ${limite}`, campos);
  assert(achado.valor_total_reais.valor === "120000000.00" && achado.valor_tipo.valor === "estimado");
  const cada = "Cada chamada será apoiada com valor de financiamento para os 15 (quinze) projetos de até R$ 21.011.779,80.";
  const ia = (tipo: string) => JSON.stringify({ valor_total_reais: r("21011779.80", cada), valor_tipo: r(tipo, cada) });
  assert(conferirResposta(ia("total"), cada, campos).valor_total_reais.estado === "falhou" && conferirResposta(ia("total"), cada, campos).valor_tipo.estado === "falhou");
  assert(conferirResposta(ia("por_agencia"), cada, campos).valor_total_reais.estado === "preenchido");
});
