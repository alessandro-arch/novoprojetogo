// Prévia isolada do Operon: o draft compartilha o backend da produção. Fora dos endereços abaixo, nenhuma gravação do Operon
// chega ao banco (tabelas e funções oe_*, IA de curadoria). Antes de levar este código para a versão principal, remover esta trava.
const HOSTS_COM_GRAVACAO = new Set([
  "projetogo.innovago.app", "projetogo.lovable.app", "id-preview--1a559eba-0539-4eb6-b753-ea572e9cc56a.lovable.app",
]);
export const MSG_PREVIA_ISOLADA = "Prévia isolada: nada é gravado, publicado, arquivado ou notificado neste endereço.";
export const hostDePrevia = (host: string) => !HOSTS_COM_GRAVACAO.has(host.trim().toLowerCase());
/** Testes automatizados usam o cliente simulado e as próprias interceptações. */
export const previaIsolada = () => import.meta.env.MODE !== "test" && typeof window !== "undefined" && hostDePrevia(window.location.hostname);

export function gravacaoOperon(url: string, method: string, base: string, rpcsLeitura: Set<string>): boolean {
  if (!base || !url.startsWith(base)) return false;
  const m = method.toUpperCase();
  const path = url.slice(base.length).split("?")[0];
  // A IA de curadoria não grava, mas gera conteúdo e custo: fica fora da prévia.
  if (path.startsWith("/functions/v1/operon")) return true;
  const rpc = path.match(/^\/rest\/v1\/rpc\/(oe_[^/]+)/);
  if (rpc) return !rpcsLeitura.has(decodeURIComponent(rpc[1]));
  if (m === "GET" || m === "HEAD" || m === "OPTIONS") return false;
  return path.startsWith("/rest/v1/oe_");
}
