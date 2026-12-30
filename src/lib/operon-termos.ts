/** Listas de termos da curadoria: ponto e vírgula, vírgula ou nova linha separam; repetidos são removidos. */
const chave = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("pt-BR");

export function separarTermos(texto: string): string[] {
  const vistos = new Set<string>();
  return texto.split(/[;,\n]/).map((t) => t.trim().replace(/\s+/g, " ")).filter((t) => {
    if (!t || vistos.has(chave(t))) return false;
    vistos.add(chave(t));
    return true;
  });
}

export const juntarTermos = (termos?: string[] | null) => (termos ?? []).join("; ");

/** Campos de busca vazios que impedem publicar. Registro sem as colunas carregadas não é avaliado. */
export function faltamParaBusca(f: { areas?: string[] | null; palavras_chave?: string[] | null; termos_proximos?: string[] | null }): string[] {
  if (f.palavras_chave === undefined) return [];
  return ([["Áreas do conhecimento", f.areas], ["Palavras-chave do edital", f.palavras_chave], ["Termos próximos", f.termos_proximos]] as const)
    .filter(([, lista]) => !lista?.some((t) => t.trim()))
    .map(([rotulo]) => rotulo);
}
