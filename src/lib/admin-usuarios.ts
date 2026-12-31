import type { SupabaseClient } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

// Funções ainda fora dos tipos gerados.
const db = supabase as unknown as SupabaseClient;

export interface Pessoa {
  id: string | null; email: string | null; nome: string | null; confirmado?: boolean; ultimo_acesso?: string | null;
  duas_etapas?: boolean; telefone?: string | null; whatsapp?: string | null; cargo?: string | null; vinculo?: string | null;
  papeis: string[]; fomento?: string | null; curador?: boolean;
  gestao: { org: string; papel: string; status: string }[];
  servicedesk: { org: string; tipo: string; matricula: string | null; status: string }[];
  contas: { id: string; nome: string; tipo: "instituicao" | "individual"; status: string; modulos: string[] }[];
}

export const EDITAVEIS = [
  ["nome", "Nome"], ["telefone", "Telefone"], ["whatsapp", "WhatsApp"], ["cargo", "Cargo"], ["vinculo", "Vínculo com a instituição"],
] as const;
export type Campo = (typeof EDITAVEIS)[number][0];

export const INDIVIDUAL = "Individuais";

/** Instituições da pessoa; sem nenhuma, ela é individual. */
export const instituicoes = (p: Pessoa): string[] => {
  const nomes = new Set([
    ...p.gestao.map(g => g.org), ...p.servicedesk.map(s => s.org),
    ...p.contas.filter(c => c.tipo === "instituicao").map(c => c.nome),
  ]);
  return nomes.size ? [...nomes].sort() : [INDIVIDUAL];
};

/** Quem é de instituição e também tem conta individual. */
export const duplicada = (p: Pessoa) => !instituicoes(p).includes(INDIVIDUAL) && p.contas.some(c => c.tipo === "individual");

const semAcento = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export const filtrar = (lista: Pessoa[], busca: string, grupo: string) => {
  const q = semAcento(busca.trim());
  return lista
    .filter(p => !grupo || instituicoes(p).includes(grupo))
    .filter(p => !q || semAcento([p.nome, p.email, ...p.servicedesk.map(s => s.matricula)].filter(Boolean).join(" ")).includes(q))
    .sort((a, b) => (a.nome ?? a.email ?? "").localeCompare(b.nome ?? b.email ?? "", "pt-BR"));
};

export async function listarPessoas(): Promise<Pessoa[]> {
  const { data, error } = await db.rpc("admin_usuarios");
  if (error) throw new Error(error.message);
  return data as Pessoa[];
}

export async function editarPessoa(id: string, dados: Partial<Record<Campo, string>>) {
  const { error } = await db.rpc("admin_editar_usuario", { p_user: id, p_dados: dados });
  if (error) throw new Error(error.message);
}

/** A página de login para onde a pessoa volta depois de trocar a senha. */
export const voltaDaSenha = (p: Pessoa) =>
  p.servicedesk.length ? "sd" : p.contas.some(c => c.modulos.includes("operon")) ? "/editais/login" : "";

export async function enviarLinkDeSenha(p: Pessoa) {
  const { data, error } = await supabase.functions.invoke("sd-password-reset", { body: { email: p.email, back: voltaDaSenha(p) } });
  let msg: string | undefined = data?.error;
  if (error && !msg) {
    try { msg = (await (error as { context?: Response }).context?.json())?.error; } catch { /* sem corpo */ }
  }
  if (error || msg) throw new Error(msg ?? "Não foi possível enviar o link.");
}
