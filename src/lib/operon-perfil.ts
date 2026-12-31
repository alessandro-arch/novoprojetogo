import { supabase } from "@/integrations/supabase/client";
import { separarTemas } from "@/lib/operon-para-voce";

export interface Perfil {
  orcid: string; lattes_url: string; bio: string; palavras_chave: string[]; projeto_atual: string;
  vinculo: string; instituicao_tipo: string; orientacao: string[]; procura: string[]; municipio: string;
  consentimento_lgpd: boolean; concluido_em: string | null;
}

export const PERFIL_VAZIO: Perfil = {
  orcid: "", lattes_url: "", bio: "", palavras_chave: [], projeto_atual: "", vinculo: "",
  instituicao_tipo: "", orientacao: [], procura: [], municipio: "", consentimento_lgpd: false, concluido_em: null,
};

/** Devolve o ORCID no formato 0000-0000-0000-000X, ou vazio se o dígito não conferir. */
export function lerOrcid(texto: string): string {
  const d = texto.trim().replace(/^https?:\/\/(www\.)?orcid\.org\//i, "").replace(/[-\s/]/g, "").toUpperCase();
  if (!/^\d{15}[\dX]$/.test(d)) return "";
  let total = 0;
  for (const c of d.slice(0, 15)) total = (total + Number(c)) * 2;
  const digito = (12 - (total % 11)) % 11;
  return (digito === 10 ? "X" : String(digito)) === d[15] ? d.match(/.{4}/g)!.join("-") : "";
}

/** Aceita o link do currículo ou os 16 números. */
export function lerLattes(texto: string): string {
  const t = texto.trim();
  const m = t.match(/^(?:(?:https?:\/\/)?(?:lattes|busca-cv-lattes)\.cnpq\.br\/(?:curriculo\/)?)?(\d{16})\/?$/i);
  return m ? `http://lattes.cnpq.br/${m[1]}` : "";
}

type Texto = { content?: string | null } | null | undefined;
export interface RegistroOrcid {
  person?: {
    biography?: Texto;
    keywords?: { keyword?: { content?: string | null }[] | null } | null;
  } | null;
}

export function dadosDoOrcid(r: RegistroOrcid): { bio: string; palavras_chave: string[] } {
  return {
    bio: r.person?.biography?.content?.trim() ?? "",
    palavras_chave: separarTemas((r.person?.keywords?.keyword ?? []).map(k => k.content ?? "").join(";")),
  };
}

/** Leitura dos dados públicos. Se falhar, o pesquisador preenche à mão. */
export async function buscarOrcid(orcid: string) {
  const resposta = await fetch(`https://pub.orcid.org/v3.0/${orcid}/record`, {
    headers: { Accept: "application/json" }, signal: AbortSignal.timeout(10000),
  });
  if (!resposta.ok) throw new Error("ORCID indisponível");
  return dadosDoOrcid(await resposta.json() as RegistroOrcid);
}

export const perfilCompleto = (p: Perfil) =>
  p.consentimento_lgpd && p.palavras_chave.length >= 5 && p.bio.trim().length >= 20 &&
  p.projeto_atual.trim().length >= 10 && !!p.vinculo && !!p.instituicao_tipo &&
  p.orientacao.length > 0 && p.procura.length > 0 && p.municipio.trim().length >= 4;

export async function carregarPerfil(userId: string): Promise<Perfil | null> {
  const { data, error } = await supabase.from("oe_perfil").select("*").eq("user_id", userId).maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const p = { ...PERFIL_VAZIO };
  for (const chave of Object.keys(p) as (keyof Perfil)[]) {
    const v = (data as Record<string, unknown>)[chave];
    if (v !== null && v !== undefined) (p as Record<string, unknown>)[chave] = v;
  }
  return p;
}

export async function salvarPerfil(userId: string, p: Perfil) {
  const { error } = await supabase.from("oe_perfil").upsert({ ...p, user_id: userId, updated_at: new Date().toISOString() });
  if (error) throw error;
}

export async function apagarPerfil(userId: string) {
  const { error } = await supabase.from("oe_perfil").delete().eq("user_id", userId);
  if (error) throw error;
}
