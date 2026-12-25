import { it } from "vitest";
import fs from "fs";
import { type EditalRow } from "@/pages/editais/CuradoriaPage";
import type { LinhaFicha } from "@/lib/operon-ficha-propostas";
import { filaDoLote } from "@/lib/operon-curadoria-lote";
it("diag", () => {
  const dados = JSON.parse(fs.readFileSync("/tmp/fila-1005.json", "utf8"));
  const AGORA = new Date("2026-12-25T10:05:00Z").getTime();
  const editais = dados.editais.map((e: any) => ({ ...e, oe_rodada: dados.rodadas.filter((r: any) => r.edital_id === e.id) })) as EditalRow[];
  const linhas: Record<string, LinhaFicha[]> = {};
  for (const l of dados.extracoes as LinhaFicha[]) (linhas[l.edital_id] ??= []).push(l);
  const f = filaDoLote(editais, linhas, {}, AGORA);
  const out: string[] = [];
  out.push(JSON.stringify(Object.fromEntries(Object.entries(f.grupos).map(([k, v]) => [k, v.length]))));
  for (const a of f.analises.sort((x, y) => x.grupo.localeCompare(y.grupo))) {
    out.push(`\n## [${a.grupo}] ${a.edital.oe_fonte?.slug} ${a.edital.numero} ${a.edital.titulo.slice(0, 60)} | sit=${a.situacao} fonte=${a.edital.situacao}`);
    a.criticas.forEach(c => out.push(`  CRIT ${c.tema}: ${c.texto.slice(0, 300)}`));
    a.ressalvas.forEach(c => out.push(`  RESS: ${c.slice(0, 300)}`));
    a.notas.forEach(c => out.push(`  NOTA: ${c.slice(0, 200)}`));
    a.sintese.forEach(s => out.push(`  S ${s.chave} [${s.origem}${s.substitui !== undefined ? " SUBST" : ""}]: ${s.texto.slice(0, 170)}`));
  }
  fs.writeFileSync("/tmp/diag.txt", out.join("\n"));
});
