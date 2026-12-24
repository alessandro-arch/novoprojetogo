# AGENTS
- FINEP call pages (`www.finep.gov.br/l/<id>`) carry no PDF link in their HTML, so finep.ts resolves the newest main edital/regulation PDF from the portal's own public document list, using the read-only client the page publishes (read at run time, never stored); the resolved URL still passes the same PDF allowlist, DNS and size checks on every batch.
