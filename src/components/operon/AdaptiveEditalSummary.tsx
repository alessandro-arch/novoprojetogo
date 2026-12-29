import { type AdaptiveSummary, publicDirectiveUrl, visibleFields } from "../../lib/operon-adaptive-summary";

/** Presentation-only integration seam. No mutation callback, network fetch, or implicit fallback. */
export default function AdaptiveEditalSummary({ summary }: { summary: AdaptiveSummary }) {
  try {
    if (!summary.title.trim()) throw new Error("Título ausente.");
    const fields = visibleFields(summary.fields);
    const directive = summary.directive;
    const href = directive ? publicDirectiveUrl(directive) : null;
    return (
      <section aria-label="Ficha adaptativa do edital" className="space-y-3">
        <header>
          <h2 className="font-semibold">{summary.title}</h2>
          {summary.editorialNote && <p className="text-sm text-muted-foreground">{summary.editorialNote}</p>}
        </header>
        <div aria-label="Campos essenciais" className="space-y-2">
          {fields.map((field) => <p key={field.key}><strong>{field.label}:</strong> {field.text}</p>)}
        </div>
        {directive && href && <p className="text-sm">{directive.title}{directive.version ? " · " + directive.version : ""}. <a href={href} target="_blank" rel="noopener noreferrer" className="underline">Consultar diretriz oficial</a></p>}
        {fields.some((field) => field.evidence.length > 0) && (
          <details aria-label="Evidências documentais">
            <summary>Referências documentais</summary>
            {fields.filter((field) => field.evidence.length > 0).map((field) => (
              <div key={field.key} className="mt-2"><strong>{field.label}</strong>
                <ul>{field.evidence.map((ref, index) => <li key={index}>{ref.label}{ref.page === undefined ? "" : " · página " + ref.page}{ref.section ? " · " + ref.section : ""}</li>)}</ul>
              </div>
            ))}
          </details>
        )}
      </section>
    );
  } catch {
    return <p role="status">Ficha compacta indisponível: informações documentais não confirmadas.</p>;
  }
}
