import { describe, it, expect, vi } from "vitest";
import { act } from "react";
import { createRoot } from "react-dom/client";
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import dados from "./fixtures/cnpq-validacao-final.json";
import { avaliar, separarVigentes, usarSelecionadas, pendenciasDaFicha, type EditalFicha, type LinhaFicha, type RodadaFicha, type DocumentoFicha } from "@/lib/operon-ficha-propostas";
import { lerProposta, bloqueios, comoLinhaProposta } from "@/lib/operon-propostas-elegibilidade";
import { FichaPropostasView } from "@/components/operon/v21/FichaPropostas";
vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: vi.fn(() => { throw Error("Não acessar produção"); }) } }));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: null }) }));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));
function ficha(numero: string) {
 const edital = dados.editais.find(e => e.numero === numero)! as EditalFicha;
 const linhas = dados.extracoes.filter(l => l.edital_id === edital.id) as LinhaFicha[];
 const rodadas = dados.rodadas.filter(l => l.edital_id === edital.id) as RodadaFicha[];
 const documentos = dados.documentos.filter(l => l.edital_id === edital.id) as DocumentoFicha[];
 const { vigentes, superadas } = separarVigentes(linhas);
 const avaliacoes = vigentes.map(l => avaliar(l, edital, rodadas, vigentes));
 return { edital, linhas, rodadas, documentos, vigentes, superadas, avaliacoes };
}
describe("Validação final CNPq com cópia real de 25/12/2026", () => {
 it.each(["22/2026", "23/2026", "27/2026", "35/2026", "37/2026", "38/2026", "40/2026"])("%s: abre todos os dados sem IA e uso em lote não aprova nem altera dados", async numero => {
  const f = ficha(numero), gerar = vi.fn(), antes = JSON.stringify(f.linhas);
  const el = document.createElement("div"); document.body.appendChild(el); const root = createRoot(el);
  await act(async () => root.render(<MemoryRouter><QueryClientProvider client={new QueryClient()}><FichaPropostasView {...f} curador="Curador teste" gerar={gerar} /></QueryClientProvider></MemoryRouter>));
  expect(el.querySelector('article[aria-label="Proposta: Resumo (TL;DR)"]')).not.toBeNull();
  expect(el.querySelector('article[aria-label="Proposta de contrapartida vigente"]')).not.toBeNull();
  const b = [...el.querySelectorAll("button")].find(b => b.textContent === "Usar todas as sugestões válidas")!; await act(async () => b.click());
  expect(gerar).not.toHaveBeenCalled(); expect(JSON.stringify(f.linhas)).toBe(antes);
  const r = usarSelecionadas(f.avaliacoes, f.avaliacoes.filter(a => a.selecionavel).map(a => a.linha.id));
  for (const e of r.emUso) expect(f.edital[e.destino as keyof EditalFicha] || (e.destino === "hora_declarada" ? null : undefined)).toBeFalsy();
  expect(el.textContent).not.toContain("Aprovada pela curadoria");
  await act(async () => root.unmount()); el.remove();
 });
 it("27: prazo retificado 03/03/2027, 18h30 BRT e parceria preservada", () => {
  const f = ficha("27/2026"); const prazo = f.avaliacoes.find(a => a.linha.campo === "prazo_submissao")!;
  expect(prazo.exibicao).toBe("03/03/2027"); expect(prazo.avisos).toEqual([]);
  expect(f.avaliacoes.find(a => a.linha.campo === "hora_limite_sugerida")!.valorDestino).toBe("18:30");
  expect(f.documentos.some(d => d.id === prazo.linha.documento_id && d.tipo === "retificacao")).toBe(true);
  expect(f.linhas.find(l => l.campo === "requisitos_ies")!.valor).toContain("prefeitura ou consórcio municipal");
  expect(f.avaliacoes.find(a => a.linha.campo === "restricao_ies_sugerida")!.selecionavel).toBe(false);
 });
 it("35: pesquisador proponente, ICT executora e vínculo de equipe não autoriza parceira", () => {
  const f = ficha("35/2026");
  const ps = f.vigentes.filter(l => l.campo === "elegibilidade_participante").map(lerProposta).filter(r => r.ok).map(r => r.ok && r.proposta).filter(Boolean);
  expect(ps.some(p => p.tipo_participante === "pesquisador" && p.papel === "proponente")).toBe(true);
  expect(ps.some(p => p.tipo_participante === "ict" && p.papel === "executora")).toBe(true);
  for (const p of ps.filter(p => p.papel === "parceira")) expect(bloqueios(p).join(" ")).toMatch(/Vínculo de integrante/);
  expect(f.superadas.some(l => l.campo === "elegibilidade_participante")).toBe(true);
 });
 it("38: instituição executora ICT é exigência, não aprovação da matriz", () => {
  const f = ficha("38/2026"); expect(f.linhas.find(l => l.campo === "requisitos_ies")!.valor).toContain("obrigatoriamente ser ICT");
  for (const l of f.vigentes.filter(l => l.campo === "elegibilidade_participante")) { const r = lerProposta(l); expect(r.ok).toBe(true); if (r.ok) expect(comoLinhaProposta(r.proposta).status).toBe("proposto"); }
 });
 it("40: empresa privada brasileira executora não é ICT e textos conflitantes não são usados", () => {
  const f = ficha("40/2026"); expect(f.vigentes.some(l => l.campo === "elegibilidade_participante" && JSON.parse(l.valor!).tipo_participante === "empresa" && JSON.parse(l.valor!).papel === "executora")).toBe(true);
  for (const campo of ["requisitos_ies", "restricao_ies_sugerida", "resumo_tldr"]) { const a = f.avaliacoes.find(a => a.linha.campo === campo)!; expect(a.selecionavel).toBe(false); expect(a.avisos.join(" ")).toMatch(/Divergência institucional/); }
 });
 it("nenhum campo já preenchido é sobrescrito, mesmo cortado; revisadas e superadas não reaplicadas", () => {
  const f = ficha("22/2026"), l = f.vigentes.find(l => l.campo === "resumo_tldr")!;
  expect(avaliar(l, { ...f.edital, resumo_tldr: "Curado..." }, f.rodadas).selecionavel).toBe(false);
  expect(avaliar({ ...l, status: "aprovado" }, f.edital, f.rodadas).selecionavel).toBe(false);
  expect(separarVigentes([{ ...l, valor: '{"superado":true,"valor":"antigo"}' }]).vigentes).toHaveLength(0);
 });
 it("nacional exige trecho explícito e ausência permanece desconhecida", () => {
  const f = ficha("35/2026"), a = f.avaliacoes.find(a => a.linha.campo === "abrangencia")!;
  expect(a.selecionavel).toBe(false); expect(a.avisos.join(" ")).toMatch(/sem evidência explícita/);
  expect(avaliar({ ...a.linha, trecho_origem: "Abrangência nacional: participação de qualquer UF." }, f.edital, f.rodadas).selecionavel).toBe(true);
 });
 it("ICT privada com fins lucrativos jamais pode ser aprovada", () => {
  const f = ficha("38/2026"), l = f.vigentes.find(l => l.campo === "elegibilidade_participante" && JSON.parse(l.valor!).tipo_participante === "ict")!;
  const r = lerProposta({ ...l, valor: JSON.stringify({ ...JSON.parse(l.valor!), natureza: "privada_com_fins_lucrativos", estado: "permitido" }) });
  expect(r.ok).toBe(true); if (r.ok) expect(bloqueios(r.proposta).join(" ")).toMatch(/ICT.*fins lucrativos/);
 });
 it("lacunas reais de contrapartida e referências permanecem sem números inventados", () => {
  for (const e of dados.editais) { const f = ficha(e.numero); expect(pendenciasDaFicha(f.edital, f.rodadas, f.linhas).join(" ")).toMatch(/Contrapartida.*desconhecidos/); expect(JSON.parse(f.linhas.find(l => l.campo === "contrapartida_estruturada")!.valor!).percentual).toBeNull(); }
 });
});
