import { normalizarBusca, prazoEdital, situacaoPortal, type EditalPublicado } from "@/lib/operon-portal";

/** Temas do pesquisador. Ficam só neste navegador até existir um perfil no banco. */
export const lerTemas = (userId: string): string[] => {
  try {
    const v = JSON.parse(localStorage.getItem(`oe-temas:${userId}`) ?? "[]");
    return Array.isArray(v) ? separarTemas(v.join(";")) : [];
  } catch { return []; }
};
export const salvarTemas = (userId: string, temas: string[]) => {
  try { localStorage.setItem(`oe-temas:${userId}`, JSON.stringify(temas)); } catch { /* preferência opcional */ }
};

const limpar = (t: string) => normalizarBusca(t).replace(/[^a-z0-9]+/g, " ").trim();

export function separarTemas(texto: string): string[] {
  const vistos = new Set<string>();
  return texto.split(/[;,\n]/).map(t => t.trim()).filter(t => {
    const chave = limpar(t);
    if (chave.length < 3 || vistos.has(chave)) return false;
    vistos.add(chave);
    return true;
  });
}

/** Temas que aparecem na ficha como palavra inteira (aceita plural simples). */
export function temasEncontrados(e: EditalPublicado, temas: string[]): string[] {
  const texto = ` ${limpar([e.titulo, e.categoria, ...(e.areas ?? []), ...(e.palavras_chave ?? []), ...(e.termos_proximos ?? [])].filter(Boolean).join(" ; "))} `;
  return temas.filter(t => {
    const termo = limpar(t).replace(/s$/, "");
    return texto.includes(` ${termo} `) || texto.includes(` ${termo}s `);
  });
}

export interface Sugestao { edital: EditalPublicado; temas: string[] }

/** Abertos, com mais temas em comum primeiro e, no empate, o prazo mais próximo. */
export function sugerir(rows: EditalPublicado[], temas: string[], agora = Date.now()): Sugestao[] {
  const prazo = (e: EditalPublicado) => Date.parse(prazoEdital(e, agora) ?? "") || Infinity;
  return rows
    .filter(e => e.status_curadoria === "publicado" && situacaoPortal(e, agora) === "aberto")
    .map(edital => ({ edital, temas: temasEncontrados(edital, temas) }))
    .filter(s => !temas.length || s.temas.length > 0)
    .sort((a, b) => b.temas.length - a.temas.length || prazo(a.edital) - prazo(b.edital));
}
