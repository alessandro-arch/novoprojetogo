# Adaptive edital summary (presentation seam)

Use this read-only component with a documentary projection supplied by the caller. Each edital may declare different fields. A field with evidence is supported; a field whose value has not been established is pending or unknown; only a genuinely non-applicable field is omitted.

```tsx
<AdaptiveEditalSummary summary={{
  title: "Exemplo sintético",
  editorialNote: "Síntese editorial, não redação formal.",
  fields: [
    { key: "modality", label: "Modalidade", state: "supported", text: "Bolsa de mestrado", evidence: [{ label: "Edital", section: "Objeto" }] },
    { key: "deadline", label: "Prazo", state: "pending" },
  ],
  directive: { title: "Edital oficial", url: "https://example.org/notice.pdf" }
}} />
```

The caller remains responsible for verifying the documentary facts and official public URL. This component does not perform extraction, write, publish, or authorize a mutation. It is not connected to an active route by this change; adopting it in a specific workflow requires a separately reviewed integration and persistence contract. No private runtime configuration belongs here.

Standalone demonstration: open `/adaptive-review.html` on the existing local Vite dev server. It imports only the presentation and local styles; no application client, authentication, or native record. For an independent build: `vite build --config vite.adaptive-review.config.ts`. The ordinary application build and routes remain unchanged.
