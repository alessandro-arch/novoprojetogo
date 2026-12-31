import { describe, expect, it } from "vitest";
import { demonstrationSchema, DEMONSTRATION_MODULES } from "@/lib/demonstration";
const valid = { name: "Pessoa de teste", institution: "Instituição de teste", email: "pessoa@example.org", module: "Operon Fomento", message: "" };
describe("Pedidos de demonstração", () => {
  it("exige nome, instituição, e-mail e módulo válidos", () => {
    for (const field of ["name", "institution", "email", "module"]) expect(demonstrationSchema.safeParse({ ...valid, [field]: "" }).success).toBe(false);
    expect(demonstrationSchema.safeParse({ ...valid, email: "invalido" }).success).toBe(false);
  });
  it("aceita os quatro módulos e Ainda não sei, com mensagem opcional", () => {
    for (const module of DEMONSTRATION_MODULES) expect(demonstrationSchema.safeParse({ ...valid, module }).success).toBe(true);
  });
  it("limita o tamanho dos dados e normaliza o e-mail", () => {
    for (const [field, max] of [["name", 100], ["institution", 180], ["message", 2000]] as const) expect(demonstrationSchema.safeParse({ ...valid, [field]: "x".repeat(max + 1) }).success).toBe(false);
    expect(demonstrationSchema.parse({ ...valid, email: " PESSOA@example.org " }).email).toBe("pessoa@example.org");
  });
});
