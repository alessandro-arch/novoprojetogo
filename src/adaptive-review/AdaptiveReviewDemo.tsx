import AdaptiveEditalSummary from "../components/operon/AdaptiveEditalSummary";
import type { AdaptiveSummary } from "../lib/operon-adaptive-summary";

// A public documentary example; no application record, private IDs or runtime configuration.
const horizon: AdaptiveSummary = {
  title: "Horizonte Europa — apoio FAPES",
  editorialNote: "Exemplo de síntese editorial de uma diretriz pública; não é reprodução formal do objetivo.",
  fields: [
    { key: "purpose", label: "Finalidade", state: "supported", text: "projetos colaborativos de pesquisa e inovação (Pilar II, categoria C).", evidence: [{ label: "Diretrizes FAPES", page: 3 }] },
    { key: "eligibility", label: "Elegibilidade", state: "supported", text: "pesquisador do ES como co-PI.", evidence: [{ label: "Diretrizes FAPES", page: 3 }, { label: "Elegibilidade", page: 4 }] },
    { key: "support", label: "Apoio", state: "supported", text: "até €25 mil/ano por projeto, até 48 meses; máximo de dois projetos/ano.", evidence: [{ label: "Apoio FAPES", page: 6 }] },
    { key: "requirements", label: "Requisitos essenciais", state: "supported", text: "elegibilidade prévia e aprovação da proposta europeia.", evidence: [{ label: "Consulta prévia", page: 4 }, { label: "Aprovação", page: 6 }] },
    { key: "deadline", label: "Prazo", state: "supported", text: "conforme a chamada europeia.", evidence: [{ label: "Procedimentos de submissão", page: 5 }] },
  ],
  directive: { title: "Diretrizes FAPES — primeira alteração", version: "16/09/2025", url: "https://fapes.es.gov.br/media/Editais/Diretrizes_Fapes_Horizon_Europe_2021-2027-DITEC_-_16-09-25.pdf?v=1758735781000" },
};
const synthetic: AdaptiveSummary = {
  title: "Bolsa acadêmica — chamada fictícia",
  editorialNote: "Exemplo ilustrativo, sem edital real associado.",
  fields: [
    { key: "modality", label: "Modalidade", state: "supported", text: "Bolsa de mestrado", evidence: [{ label: "Fonte fictícia", section: "Objeto" }] },
    { key: "amount", label: "Valor", state: "unknown" },
    { key: "deadline", label: "Prazo", state: "pending", reason: "Aguardar edital." },
    { key: "matching", label: "Contrapartida", state: "not_applicable" },
  ],
};
export default function AdaptiveReviewDemo() {
  return (
    <main className="review-shell">
      <header className="review-header">
        <span className="review-tag">PRÉVIA · SOMENTE LEITURA</span>
        <h1>Uma ficha para cada tipo de edital</h1>
        <p>Exemplos de apresentação adaptativa. Não consultam, alteram ou publicam registros da plataforma.</p>
      </header>
      <div className="review-grid">
        <article className="review-card"><AdaptiveEditalSummary summary={horizon} /></article>
        <article className="review-card"><AdaptiveEditalSummary summary={synthetic} /></article>
      </div>
    </main>
  );
}
