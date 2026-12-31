import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import {
  AcessoNegado, MAX_PDF_BYTES, REGRA_FOMENTO, REGRA_PARECER, criarLimitador, exigirAcesso,
  validarPdfBase64, validarPedidoParecer, type ClienteAcesso,
} from "../../supabase/functions/_shared/iaPolicy";

const cliente = (o: { user?: boolean; rpc?: (nome: string, args: Record<string, unknown>) => unknown; erro?: boolean }) => {
  const rpc = vi.fn(async (nome: string, args: Record<string, unknown>) =>
    ({ data: o.rpc?.(nome, args) ?? false, error: o.erro ? new Error("falha") : null }));
  const getUser = vi.fn(async () => ({ data: { user: o.user === false ? null : { id: "u1" } }, error: null }));
  return { auth: { getUser }, rpc } satisfies ClienteAcesso;
};
const status = async (p: Promise<unknown>) => p.then(() => 200, e => (e as AcessoNegado).status);

describe("acesso às funções de IA", () => {
  it("nega sem sessão, sem consultar o banco", async () => {
    const c = cliente({});
    expect(await status(exigirAcesso(c, null, REGRA_FOMENTO))).toBe(401);
    expect(await status(exigirAcesso(c, "Basic abc", REGRA_FOMENTO))).toBe(401);
    expect(c.auth.getUser).not.toHaveBeenCalled();
  });
  it("nega chave pública ou sessão inválida", async () => {
    expect(await status(exigirAcesso(cliente({ user: false }), "Bearer chave-publica", REGRA_FOMENTO))).toBe(401);
  });
  it("exige papel de escrita no Fomento", async () => {
    expect(await status(exigirAcesso(cliente({}), "Bearer t", REGRA_FOMENTO))).toBe(403);
    expect(await exigirAcesso(cliente({ rpc: () => true }), "Bearer t", REGRA_FOMENTO)).toBe("u1");
  });
  it("parecer aceita avaliador e administração da plataforma, e mais ninguém", async () => {
    const com = (papel: string) => cliente({ rpc: (_n, a) => a._role === papel });
    expect(await status(exigirAcesso(com("reviewer"), "Bearer t", REGRA_PARECER))).toBe(200);
    expect(await status(exigirAcesso(com("icca_admin"), "Bearer t", REGRA_PARECER))).toBe(200);
    expect(await status(exigirAcesso(com("proponente"), "Bearer t", REGRA_PARECER))).toBe(403);
  });
  it("falha na consulta nega o acesso", async () => {
    expect(await status(exigirAcesso(cliente({ rpc: () => true, erro: true }), "Bearer t", REGRA_FOMENTO))).toBe(503);
  });
  it("limita por usuário e libera depois da janela", () => {
    const limitar = criarLimitador(2, 1000);
    limitar("a", 0); limitar("a", 1);
    expect(() => limitar("a", 2)).toThrow(AcessoNegado);
    expect(() => limitar("b", 2)).not.toThrow();
    expect(() => limitar("a", 1002)).not.toThrow();
  });
});

describe("conteúdo enviado à IA", () => {
  it("aceita PDF e recusa vazio, outro formato e arquivo grande", () => {
    const pdf = btoa("%PDF-1.7 conteudo");
    expect(validarPdfBase64(pdf)).toBe(pdf);
    for (const v of [undefined, "", 3, btoa("texto comum"), "###"]) expect(() => validarPdfBase64(v)).toThrow(AcessoNegado);
    expect(() => validarPdfBase64("A".repeat(Math.ceil(MAX_PDF_BYTES / 3) * 4 + 4))).toThrow(/15 MB/);
  });
  it("aceita PDF grande cujo início precisa ser decodificado em parte", () => {
    expect(() => validarPdfBase64(btoa("%PDF-1.4" + "x".repeat(5000)))).not.toThrow();
  });
  it("parecer exige critérios e tem tamanho máximo", () => {
    expect(() => validarPedidoParecer({ scores: [{}] })).not.toThrow();
    expect(() => validarPedidoParecer({})).toThrow(AcessoNegado);
    expect(() => validarPedidoParecer({ scores: Array(51).fill({}) })).toThrow(AcessoNegado);
    expect(() => validarPedidoParecer({ scores: [{}], proposalContent: { a: "x".repeat(200_001) } })).toThrow(/grande/);
  });
});

describe("as funções conferem o acesso antes de gastar crédito", () => {
  it.each(["extract-fomento-pdf", "generate-review-draft"])("%s", nome => {
    const codigo = readFileSync(`supabase/functions/${nome}/index.ts`, "utf8");
    const acesso = codigo.indexOf("await exigirAcesso(");
    expect(acesso).toBeGreaterThan(0);
    expect(acesso).toBeLessThan(codigo.indexOf("await req.json()"));
    expect(acesso).toBeLessThan(codigo.indexOf("ai.gateway.lovable.dev"));
    expect(codigo).not.toMatch(/substring\(0, 500\)\)/);
  });
});
