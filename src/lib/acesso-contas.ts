import type { SupabaseClient } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

// As tabelas ainda não existem nos tipos gerados. Regenerar depois de aplicar a migração.
const db = supabase as unknown as SupabaseClient;

export const MODULOS = [
  { id: "operon", nome: "Operon Fomento" },
  { id: "gestao", nome: "ProjetoGO Gestão" },
  { id: "editais", nome: "ProjetoGO Editais" },
  { id: "servicedesk", nome: "Service Desk" },
] as const;
export type Modulo = (typeof MODULOS)[number]["id"];

export interface Conta {
  id: string; tipo: "instituicao" | "individual"; nome: string; status: "ativa" | "suspensa"; licencas: number | null;
  acesso_modulos: { modulo: Modulo; valido_ate: string | null }[];
  acesso_emails: { email: string }[];
  acesso_dominios: { dominio: string }[];
}

export const normalizarEntrada = (t: string) => t.trim().toLowerCase().replace(/^@/, "");
export const ehEmail = (t: string) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(t);

export const moduloVigente = (validoAte: string | null, hoje: string) => !validoAte || validoAte >= hoje;

const conferir = ({ error }: { error: { message: string } | null }) => { if (error) throw new Error(error.message); };

export async function listarContas(): Promise<Conta[]> {
  const { data, error } = await db.from("acesso_contas")
    .select("*, acesso_modulos(modulo, valido_ate), acesso_emails(email), acesso_dominios(dominio)").order("nome");
  if (error) throw new Error(error.message);
  return data as Conta[];
}

export async function criarConta(c: { tipo: Conta["tipo"]; nome: string; licencas: number | null; modulos: Modulo[]; validoAte: string | null; entrada: string }) {
  const { data, error } = await db.from("acesso_contas")
    .insert({ tipo: c.tipo, nome: c.nome.trim(), licencas: c.tipo === "individual" ? 1 : c.licencas }).select("id").single();
  if (error) throw new Error(error.message);
  try {
    conferir(await db.from("acesso_modulos").insert(c.modulos.map(modulo => ({ conta_id: data.id, modulo, valido_ate: c.validoAte }))));
    await incluirEntrada(data.id, c.entrada);
  } catch (erro) {
    await db.from("acesso_contas").delete().eq("id", data.id);
    throw erro;
  }
}

/** Com "@" é e-mail; sem "@" é domínio da instituição. */
export async function incluirEntrada(contaId: string, texto: string) {
  const v = normalizarEntrada(texto);
  conferir(ehEmail(v)
    ? await db.from("acesso_emails").insert({ conta_id: contaId, email: v })
    : await db.from("acesso_dominios").insert({ conta_id: contaId, dominio: v }));
}
export async function retirarEmail(contaId: string, email: string) {
  conferir(await db.from("acesso_emails").delete().eq("conta_id", contaId).eq("email", email));
}
export async function retirarDominio(contaId: string, dominio: string) {
  conferir(await db.from("acesso_dominios").delete().eq("conta_id", contaId).eq("dominio", dominio));
}
export async function definirModulo(contaId: string, modulo: Modulo, ativo: boolean, validoAte: string | null) {
  conferir(ativo
    ? await db.from("acesso_modulos").upsert({ conta_id: contaId, modulo, valido_ate: validoAte })
    : await db.from("acesso_modulos").delete().eq("conta_id", contaId).eq("modulo", modulo));
}
export async function definirStatus(contaId: string, status: Conta["status"]) {
  conferir(await db.from("acesso_contas").update({ status }).eq("id", contaId));
}
