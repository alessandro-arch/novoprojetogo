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
