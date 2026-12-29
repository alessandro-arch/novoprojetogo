import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it } from "vitest";
import AdaptiveReviewDemo from "./AdaptiveReviewDemo";

it("renders two independent examples without application controls or extra fields", async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  const host = document.createElement("div"); document.body.appendChild(host);
  const root = createRoot(host);
  try {
    await act(async () => root.render(<AdaptiveReviewDemo />));
    const groups = Array.from(host.querySelectorAll('[aria-label="Campos essenciais"]'));
    expect(groups.map(g => g.querySelectorAll("p").length)).toEqual([5, 3]);
    expect(host.textContent).toContain("PRÉVIA");
    expect(host.querySelectorAll("button,form,input,textarea")).toHaveLength(0);
    expect(host.querySelectorAll("a")).toHaveLength(1);
    expect(host.querySelector("a")?.href).toContain("fapes.es.gov.br");
    expect(host.querySelectorAll("details[open]")).toHaveLength(0);
  } finally { await act(async () => root.unmount()); host.remove(); }
});
