# Adaptive registered-data presentation

The existing `EditalCuradoriaDetail` receives one additional read-only disclosure, collapsed by default. The parent `edital` prop is the sole input. This uses existing registered values, not unsaved changes, pending model suggestions, or independently verified documentary facts. Nonempty readable strings are shown as pending; null, empty, and missing values are unknown. Nothing is inferred as not applicable, eligible, zero, closed, approved, or published. Stored round timestamps are reproduced as recorded milestones, not certified submission deadlines or official hours. Complementary fields remain accessible without editing.

This presentation is available without a development or host flag; it adds no backend request, write, authority, publication decision or new form control. The original source link, form, proposals and save/publish controls are unchanged. It is not a writer or publication guard and does not homologate any document. The standalone `/adaptive-review.html` demo is unchanged.

Validate the existing route using synthetic mocked data and denied outbound app network. A visual review/build/test does not authorize deployment or publication.
