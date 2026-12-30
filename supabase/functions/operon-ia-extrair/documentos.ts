// Escolha dos documentos que descrevem as regras do edital. Regras puras, sem rede nem banco.
// Muitos órgãos publicam modelos, termos de adesão e avisos com o mesmo tipo do edital: ler um deles gera ficha errada.
export interface Documento {
  id: string; url: string; tipo: string | null; rotulo: string | null; formato: string | null; categoria: string | null;
  versao: number | null; publicado_em: string | null; substituido: boolean | null;
}
export type Papel = "principal" | "diretriz" | "retificacao";
export interface Escolhido { documento: Documento; papel: Papel }

const simples = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[_+.\-–—/]+/g, " ").replace(/\s+/g, " ").trim();
const decodificar = (s: string) => { try { return decodeURIComponent(s); } catch { return s; } };
const semConsulta = (url: string) => url.split(/[?#]/)[0];
/** Nome do arquivo sem os sufixos que o portal gov.br acrescenta (/@@display-file/file). */
export const nomeArquivo = (url: string) => {
  const partes = decodificar(semConsulta(url)).split("/").filter(p => p && !p.startsWith("@@") && p !== "file");
  return partes.pop() ?? "";
};
const SECUNDARIO = /\b(modelo|template|declaracao|termo (de|a) (adesao|ades|outorga|selecao|compromisso)|termo selecao|termo adesao|print|divulgacao|no site|check ?list|confidencialidade|criterios de avaliacao|formulario|form|carta de intencao|modelo cv|financial plan|faq|perguntas|manual|tutorial|passo a passo|regulamento geral|acordo de cooperacao|cooperation|cooperative|resultado|homologacao|ata|lista de|minuta|aviso|comunicado|roteiro)\b|^(sei )?(\d+ )?anexo\b|lancada a chamada/;
const PRINCIPAL = /\b(edital|chamada|chamadapublica\w*|chamadapblica\w*|announcement|joint call|regulamento|carta convite|selecao publica)/;
const DIRETRIZ = /\bdiretri(z|zes)\b/;
const REGRA_MUDOU = /^(errata_retificacao_edital|prorrogacao_inscricao)$/;

const legivel = (d: Documento) => /\.pdf$/i.test(nomeArquivo(d.url)) || /^pdf$/i.test(d.formato ?? "") || /[-_.]pdf$/i.test(nomeArquivo(d.url));
/** Arquivo de uma edição passada: cita ano e nenhum deles é o do edital nem o anterior. */
function edicaoPassada(nome: string, ano: number | null) {
  const anos = [...nome.matchAll(/\b(19|20)\d{2}\b/g)].map(m => Number(m[0]));
  return ano !== null && anos.length > 0 && anos.every(a => a < ano - 1);
}

export function papelDoDocumento(d: Documento, ano: number | null): Papel | null {
  if (d.substituido || !legivel(d)) return null;
  const nome = simples(nomeArquivo(d.url)), rotulo = simples(d.rotulo ?? "");
  // Rótulo longo é o resumo do edital copiado pelo coletor, não o nome do documento.
  const titulo = rotulo.length <= 160 ? `${nome} ${rotulo}` : nome;
  if (/^resultado/.test(d.tipo ?? "") || d.categoria === "resultado") return null;
  if (edicaoPassada(titulo, ano)) return null;
  if (d.tipo === "retificacao" || (d.tipo === "adendo" && REGRA_MUDOU.test(d.categoria ?? ""))) return "retificacao";
  if (SECUNDARIO.test(titulo)) return null;
  if (DIRETRIZ.test(titulo)) return "diretriz";
  if (PRINCIPAL.test(titulo)) return "principal";
  return d.tipo === "edital" ? "principal" : null;
}

const data = (d: Documento) => { const t = Date.parse(d.publicado_em ?? ""); return Number.isNaN(t) ? 0 : t; };
const recente = (a: Documento, b: Documento) => (b.versao ?? 0) - (a.versao ?? 0) || data(b) - data(a);
export const MAX_DOCUMENTOS = 5;
const LIMITE: Record<Papel, number> = { principal: 2, diretriz: 1, retificacao: 2 };

/** Texto principal, diretriz local (FAPES em chamada internacional) e retificações, do mais importante ao complementar. */
export function escolherDocumentos(documentos: Documento[], ano: number | null): Escolhido[] {
  const vistos = new Set<string>(), escolhidos: Escolhido[] = [];
  const classificados = documentos.map(d => ({ documento: d, papel: papelDoDocumento(d, ano) })).filter((x): x is Escolhido => x.papel !== null)
    .sort((a, b) => recente(a.documento, b.documento));
  for (const papel of ["principal", "diretriz", "retificacao"] as Papel[]) {
    let n = 0;
    for (const x of classificados) {
      // O mesmo arquivo costuma ser registrado de novo só com outro "?v=".
      const chave = nomeArquivo(x.documento.url).toLowerCase();
      if (x.papel !== papel || n >= LIMITE[papel] || vistos.has(chave)) continue;
      vistos.add(chave); n++; escolhidos.push(x);
    }
  }
  return escolhidos.slice(0, MAX_DOCUMENTOS);
}
