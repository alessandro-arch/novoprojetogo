import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";

const limit = vi.fn();
vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: () => ({ select: () => ({ limit }) }) } }));
import { orgUnica, resolverOrgFomento, semTrocarOrigem } from "@/lib/fomento-org";

describe("instituição dos registros do Fomento", () => {
  beforeEach(() => limit.mockReset());
  it("usa a instituição do usuário sem consultar o banco", async () => {
    expect(await resolverOrgFomento("a")).toBe("a");
    expect(limit).not.toHaveBeenCalled();
  });
  it("sem vínculo, só assume a instituição quando existe uma única", async () => {
    limit.mockResolvedValueOnce({ data: [{ id: "a" }] });
    expect(await resolverOrgFomento(null)).toBe("a");
    limit.mockResolvedValueOnce({ data: [{ id: "a" }, { id: "b" }] });
    expect(await resolverOrgFomento(null)).toBeNull();
    expect(orgUnica([])).toBeNull();
    expect(orgUnica(null)).toBeNull();
  });
  it("editar não troca a instituição nem o autor", () => {
    expect(semTrocarOrigem({ titulo: "t", organization_id: "b", created_by: "u" })).toEqual({ titulo: "t" });
  });
});

describe("regras do banco", () => {
  const sql = readFileSync("supabase/migrations/20261230150000_fomento_isolamento_por_instituicao.sql", "utf8");
  it("nenhuma regra nova decide só pelo papel", () => {
    const regras = sql.split("\n").filter(l => l.startsWith("CREATE POLICY"));
    expect(regras.length).toBe(36);
    for (const r of regras) {
      expect(r).not.toMatch(/has_fomento_/);
      expect(r).toMatch(/fomento_(pode_|acessa_|eh_superadmin)/);
    }
  });
  it("não toca em Service Desk nem em Operon", () => {
    expect(sql).not.toMatch(/public\.(sd|oe)_/);
  });
});
