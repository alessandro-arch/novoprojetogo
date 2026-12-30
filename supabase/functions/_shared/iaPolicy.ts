// Regras de acesso às funções de IA (extract-fomento-pdf e generate-review-draft).
// Sem importações do Deno, para também rodar nos testes do Vitest.

export const MAX_PDF_BYTES = 15 * 1024 * 1024;
// 20 arquivos por importação em lote, com folga para novas tentativas.
export const LIMITE_CHAMADAS = 60;
export const JANELA_MS = 10 * 60 * 1000;

export class AcessoNegado extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
    this.name = "AcessoNegado";
  }
}

export interface ClienteAcesso {
  auth: { getUser(token: string): Promise<{ data: { user: { id: string } | null }; error: unknown }> };
  rpc(nome: string, args: Record<string, unknown>): PromiseLike<{ data: unknown; error: unknown }>;
}
export type Regra = { rpc: string; args: (userId: string) => Record<string, unknown> };

/** Quem grava no ProjetoGO Fomento: superadmin, admin e gestor. */
export const REGRA_FOMENTO: Regra[] = [{ rpc: "has_fomento_write_access", args: id => ({ _user_id: id }) }];
/** Quem redige parecer: avaliador ou administração da plataforma. */
export const REGRA_PARECER: Regra[] = [
  { rpc: "has_role", args: id => ({ _user_id: id, _role: "reviewer" }) },
  { rpc: "has_role", args: id => ({ _user_id: id, _role: "icca_admin" }) },
];

export const tokenDoPedido = (authorization: string | null) =>
  /^Bearer\s+(\S+)$/i.exec(authorization ?? "")?.[1] ?? null;

/** Confere sessão e papel. Qualquer falha de consulta nega o acesso. Devolve o id do usuário. */
export async function exigirAcesso(cliente: ClienteAcesso, authorization: string | null, regras: Regra[]): Promise<string> {
  const token = tokenDoPedido(authorization);
  if (!token) throw new AcessoNegado(401, "Entre na sua conta para usar a IA.");
  const { data, error } = await cliente.auth.getUser(token);
  if (error || !data.user) throw new AcessoNegado(401, "Sessão inválida ou expirada. Entre novamente.");
  for (const regra of regras) {
    const r = await cliente.rpc(regra.rpc, regra.args(data.user.id));
    if (r.error) throw new AcessoNegado(503, "Não foi possível verificar seu acesso. Tente novamente.");
    if (r.data === true) return data.user.id;
  }
  throw new AcessoNegado(403, "Seu perfil não tem permissão para usar esta função.");
}

/**
 * Freio por usuário, na memória da instância. Reduz abuso acidental ou repetido,
 * mas não substitui um limite persistente: cada instância tem a sua contagem.
 */
export function criarLimitador(limite = LIMITE_CHAMADAS, janelaMs = JANELA_MS) {
  const usos = new Map<string, number[]>();
  return (userId: string, agora = Date.now()) => {
    const recentes = (usos.get(userId) ?? []).filter(t => agora - t < janelaMs);
    if (recentes.length >= limite) throw new AcessoNegado(429, "Muitas chamadas à IA em pouco tempo. Aguarde alguns minutos.");
    recentes.push(agora);
    usos.set(userId, recentes);
  };
}

/** Aceita somente PDF em base64, dentro do limite. */
export function validarPdfBase64(valor: unknown): string {
  if (typeof valor !== "string" || !valor) throw new AcessoNegado(400, "Envie um arquivo PDF.");
  if (valor.length > Math.ceil(MAX_PDF_BYTES / 3) * 4) throw new AcessoNegado(413, "O PDF excede o limite de 15 MB.");
  let inicio = "";
  try { inicio = atob(valor.slice(0, 1368)); } catch { /* tratado abaixo */ }
  if (!inicio.includes("%PDF-")) throw new AcessoNegado(400, "O arquivo enviado não é um PDF válido.");
  return valor;
}

const MAX_CRITERIOS = 50;
const MAX_TEXTO_PARECER = 200_000;
export function validarPedidoParecer(corpo: unknown): void {
  const c = corpo as { scores?: unknown } | null;
  if (!c || !Array.isArray(c.scores) || !c.scores.length || c.scores.length > MAX_CRITERIOS)
    throw new AcessoNegado(400, "Informe os critérios avaliados.");
  if (JSON.stringify(corpo).length > MAX_TEXTO_PARECER) throw new AcessoNegado(413, "O conteúdo enviado é grande demais.");
}
