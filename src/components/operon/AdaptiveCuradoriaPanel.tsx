import type { EditalRow } from "../../pages/editais/CuradoriaPage";
import { adaptiveCuradoriaSummary } from "../../lib/operon-adaptive-curadoria";
import AdaptiveEditalSummary from "./AdaptiveEditalSummary";

/** Optional read-only view of registered values; never a form/controller. */
export default function AdaptiveCuradoriaPanel({ edital }: { edital: Readonly<EditalRow> }) {
  const { primary, extra } = adaptiveCuradoriaSummary(edital);
  return <details aria-label="Consulta adaptativa: dados registrados" className="space-y-3 rounded-xl border border-border p-4 break-words">
    <summary className="cursor-pointer font-medium">Consultar dados registrados (somente leitura)</summary>
    <p className="text-sm text-muted-foreground">Dados atuais do cadastro, não verificados neste painel. Esta consulta não aprova, altera ou publica o edital.</p>
    <AdaptiveEditalSummary summary={primary} />
    <details><summary>Mais informações registradas</summary><AdaptiveEditalSummary summary={extra} /></details>
  </details>;
}
