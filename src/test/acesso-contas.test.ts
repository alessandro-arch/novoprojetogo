import { describe, expect, it } from "vitest";
import { ehEmail, moduloVigente, normalizarEntrada } from "@/lib/acesso-contas";

describe("contas e acessos", () => {
  it("separa e-mail de domínio", () => {
    expect(normalizarEntrada(" @UVV.br ")).toBe("uvv.br");
    expect(ehEmail("a@uvv.br")).toBe(true);
    expect(ehEmail("uvv.br")).toBe(false);
  });
  it("vale até o fim do dia do vencimento", () => {
    expect(moduloVigente("2026-12-31", "2026-12-31")).toBe(true);
    expect(moduloVigente("2026-12-30", "2026-12-31")).toBe(false);
    expect(moduloVigente(null, "2026-12-31")).toBe(true);
  });
});
