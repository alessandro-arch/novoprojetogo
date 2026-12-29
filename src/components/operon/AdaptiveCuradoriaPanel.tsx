import type { EditalRow } from "../../pages/editais/CuradoriaPage";
import { adaptiveCuradoriaSummary, adaptiveReviewEnabled } from "../../lib/operon-adaptive-curadoria";
import AdaptiveEditalSummary from "./AdaptiveEditalSummary";

/** Only an additional local development readout, never a form/controller. */
export default function AdaptiveCuradoriaPanel({ edital }: { edital: Readonly<EditalRow> }) {
  if (!adaptiveReviewEnabled(import.meta.env.DEV, import.meta.env.VITE_OPERON_ADAPTIVE_REVIEW, window.location.hostname)) return null;
  const { primary, extra } = adaptiveCuradoriaSummary(edital);
  return <aside aria-label="Prévia local de ficha adaptativa" className="space-y-3 rounded-xl border border-border p-4 break-words">
    <AdaptiveEditalSummary summary={primary} />
    <details><summary>Mais informações registradas</summary><AdaptiveEditalSummary summary={extra} /></details>
  </aside>;
}
