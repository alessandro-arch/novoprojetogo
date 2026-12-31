import { describe, expect, it, vi } from "vitest";
import { duplicada, filtrar, instituicoes, voltaDaSenha, type Pessoa } from "@/lib/admin-usuarios";

vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));

const base: Pessoa = { id: "1", email: "ana@uni.br", nome: "Ána", papeis: [], gestao: [], servicedesk: [], contas: [] };
const inst = { id: "c1", nome: "Uni", tipo: "instituicao" as const, status: "ativa", modulos: ["operon"] };
const indiv = { id: "c2", nome: "Ana", tipo: "individual" as const, status: "ativa", modulos: ["operon"] };

describe("Painel de usuários", () => {
  it("separa individuais de quem tem instituição", () => {
    expect(instituicoes(base)).toEqual(["Individuais"]);
    expect(instituicoes({ ...base, contas: [inst], gestao: [{ org: "Uni", papel: "proponente", status: "ativo" }] })).toEqual(["Uni"]);
  });
  it("aponta conta individual repetida", () => {
    expect(duplicada({ ...base, contas: [inst, indiv] })).toBe(true);
    expect(duplicada({ ...base, contas: [indiv] })).toBe(false);
  });
  it("busca sem acento e por matrícula", () => {
    const aluno = { ...base, id: null, nome: "Bia", email: null, servicedesk: [{ org: "Uni", tipo: "Aluno", matricula: "2026X", status: "ativo" }] };
    expect(filtrar([base, aluno], "ana", "")).toEqual([base]);
    expect(filtrar([base, aluno], "2026x", "Uni")).toEqual([aluno]);
  });
  it("devolve a pessoa ao login do módulo dela", () => {
    expect(voltaDaSenha({ ...base, contas: [inst] })).toBe("/editais/login");
    expect(voltaDaSenha(base)).toBe("");
  });
});
