import type { EditalRow } from "@/pages/editais/CuradoriaPage";
import { CONSULTAR_CONTRAPARTIDA, contrapartidaPublica } from "@/lib/operon-contrapartida-publica";

export default function ContrapartidaPublica({ e }: { e: EditalRow }) {
  const texto = contrapartidaPublica(e);
  let url: string | null = null;
  try {
    const oficial = new URL(e.url_oficial ?? "");
    if (["https:", "http:"].includes(oficial.protocol)) url = oficial.href;
  } catch { /* Fonte não disponível: não inventar um endereço. */ }
  return <p className="whitespace-pre-line break-words text-sm text-muted-foreground">
    {texto === CONSULTAR_CONTRAPARTIDA && url
      ? <a href={url} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4 text-primary">{texto}</a>
      : texto}
  </p>;
}