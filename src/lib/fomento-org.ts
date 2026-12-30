import { supabase } from "@/integrations/supabase/client";

export const AVISO_SEM_INSTITUICAO = "Sua conta não está vinculada a uma instituição. Vincule-a antes de cadastrar.";

/** Com várias instituições não há escolha automática: gravar na errada misturaria dados. */
export const orgUnica = (linhas: { id: string }[] | null | undefined): string | null =>
  linhas?.length === 1 ? linhas[0].id : null;

/** Instituição para novos registros: a do usuário ou, sem vínculo, a única que ele enxerga. */
export async function resolverOrgFomento(fomentoOrgId: string | null): Promise<string | null> {
  if (fomentoOrgId) return fomentoOrgId;
  const { data } = await supabase.from("fomento_organizations").select("id").limit(2);
  return orgUnica(data);
}

/** Na edição, o registro continua na instituição e com o autor de origem. */
export function semTrocarOrigem<T extends { organization_id?: unknown; created_by?: unknown }>(payload: T): Omit<T, "organization_id" | "created_by"> {
  const { organization_id: _org, created_by: _autor, ...resto } = payload;
  return resto;
}
