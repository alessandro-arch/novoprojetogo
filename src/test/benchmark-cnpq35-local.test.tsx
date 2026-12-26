import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import candidate from "./benchmark-cnpq35-public.fixture.json";
import EditalCuradoriaDetail from "@/components/operon/EditalCuradoriaDetail";
import { CAMPOS_LIDOS, CAMPOS_REVISAO, RESTRICOES_FORM, revisaoDaCuradoria } from "@/lib/operon-curadoria-revisao";
import { cortado, superadaNoJson, type EditalFicha, type LinhaFicha, type RodadaFicha } from "@/lib/operon-ficha-propostas";
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// Fixture synthetic based on public CNPq source; all database responses mocked.
const mocks = vi.hoisted(() => ({ update: vi.fn(), extractUpdate: vi.fn(), extractIds: vi.fn(), invoke: vi.fn(), toast: vi.fn(), tabelas: {} as Record<string, unknown[]>, role: undefined as string|undefined, erros: {} as Record<string, Error> }));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: "curador1" }, globalRole:mocks.role }) }));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: mocks.toast }) }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc: async () => ({ data: true, error: null }), functions: { invoke: mocks.invoke },
  from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null, error: null }), order: async () => ({ data: [], error: null }) }) }) }) } }));
vi.mock("@/pages/editais/CuradoriaPage", () => ({
  oe: { from: (table: string) => ({
    select: () => ({ eq: () => ({ in: () => ({ order: async () => ({ data: mocks.tabelas[table] ?? [], error: mocks.erros[table] ?? null }) }), order: async () => ({ data: mocks.tabelas[table] ?? [], error: mocks.erros[table] ?? null }) }) }),
    update: (payload: unknown) => ({ eq: async (_field:string,id:string) => { if(table==="oe_extracao") mocks.extractIds(id); (table === "oe_edital" ? mocks.update : mocks.extractUpdate)(payload); return { error: null }; } }),
  }) },
  fmtData: (v: string|null)=>v??"", rodadaVigente:()=>null, situacaoEdital:(e:{situacao:string|null})=>e.situacao,SITUACOES:{},semNumero:()=>false, exigeConfirmacaoSemRodadas:()=>false,
}));
const source = "https://www.gov.br/cnpq/pt-br/chamadas/todas-as-chamadas/chamadas-2026/chamada-no-35-2026/Chamada_35_2026.pdf";
const f = candidate.ficha;
const {objetivo,quem_pode:elegivel,recursos:recurso,requisitos_ies:requisito,contrapartida:contra,resumo_tldr:resumo} = f;
const fixture: EditalFicha = { id: "benchmark-35", numero: "35/2026", ano: 2026, titulo: f.titulo, status_curadoria: "rascunho", situacao: "aberto", url_oficial: source, publicado_em:"2026-12-15", objetivo:null, recursos:null, quem_pode:null, requisitos_ies:null, restricao_ies:null, abrangencia:null, contrapartida:null, resumo_tldr:null, oe_fonte:{slug:"cnpq",nome:"CNPq"}};
const linhas: LinhaFicha[] = Object.entries(candidate.extracoes).map(([campo,proposta],i)=>({id:"extract-"+i,edital_id:fixture.id,campo,valor:Array.isArray(proposta.valor)?proposta.valor.join(", "):String(proposta.valor),trecho_origem:campo==="objetivo"?"prevenção e enfrentamento à desinformação":campo==="abrangencia"?"1 (um) projeto por região do País":"Item "+proposta.evidencias[0].itens.join(", "),url_origem:source,documento_id:"doc",pagina:proposta.evidencias[0].paginas[0],confianca:"alta",status:proposta.status,created_at:"2026-12-25T21:00:00Z"}));
const doc = {id:"doc",url:source,tipo:"edital",publicado_em:"2026-12-15",substituido:false};
const rodadas: RodadaFicha[]=[{id:"r1",edital_id:fixture.id,ordem:1,abertura:"2026-12-15T03:00:00Z",prazo_fim:"2027-04-01T02:59:00Z",resultado_em:"2027-05-31T03:00:00Z"}];
const partial = {...fixture,objetivo:"Investigar a desinformação..."};
describe("CNPq35 isolated DOM",()=>{
 let root:Root|undefined;
 let qc:QueryClient|undefined;
 const wait=async (f:()=>void)=>{for(let i=0;i<50;i++){try{f();return;}catch{await act(async()=>{await new Promise(r=>setTimeout(r,10));});}}f();};
 const field=(id:string)=>(document.getElementById(id) as HTMLTextAreaElement).value;
 const button=(s:string)=>[...document.querySelectorAll("button")].find(b=>b.textContent?.trim()===s);
 async function open(edital:EditalFicha,rows=linhas,docs=[doc]){
  mocks.tabelas={oe_extracao:rows,oe_rodada:rodadas,oe_documento:docs};
  const el=document.createElement("div");document.body.append(el);root=createRoot(el);qc=new QueryClient({defaultOptions:{queries:{retry:false}}});
  await act(async()=>root?.render(<QueryClientProvider client={qc!}><EditalCuradoriaDetail edital={{areas:[],...edital,oe_rodada:rodadas} as never}/></QueryClientProvider>));
  await wait(()=>expect(field("resumo-tldr")).toBe(resumo));
 }
 beforeEach(()=>{vi.clearAllMocks();mocks.erros={};mocks.role=undefined;});
 afterEach(async()=>{await act(async()=>root?.unmount());qc?.clear();document.body.innerHTML="";});
 it("zero IA for empty objective and plain-text valid proposals",async()=>{
   await open(fixture);
   for(const [id,valor] of [["campo-objetivo",objetivo],["campo-quem_pode",elegivel],["campo-recursos",recurso],["campo-requisitos_ies",requisito],["campo-contrapartida",contra]]) expect(field(id)).toBe(valor);
   expect(mocks.invoke).not.toHaveBeenCalled();expect(mocks.update).not.toHaveBeenCalled();
 });
 it("known truncated objective staged automatically from candidate; unreviewed does not save",async()=>{
   await open(partial);
   expect(field("campo-objetivo")).toBe(objetivo);
   expect(document.querySelector('[data-campo="objetivo"]')?.getAttribute("data-situacao")).toBe("pendente");
   expect(document.querySelector('[data-campo="objetivo"]')?.closest("details")?.open).toBe(true);
   expect(document.querySelector('[data-campo="objetivo"]')?.textContent).toContain("provisório");
   expect(document.querySelector('[data-campo="objetivo"] [aria-hidden="true"]')?.parentElement?.textContent).toContain("Página 1");
   expect(document.querySelector('[data-campo="objetivo"] a[href="'+source+'"]')).not.toBeNull();
   expect(button("Aprovar e publicar")?.disabled).toBe(true);
   await act(async()=>button("Salvar como em revisão")?.click());
   await wait(()=>expect(mocks.update).toHaveBeenCalled());
   expect(mocks.update.mock.calls[0][0]).not.toHaveProperty("objetivo");
   expect(revisaoDaCuradoria(partial,rodadas,linhas).itens.objetivo).toMatchObject({situacao:"alternativa",valorProposto:objetivo});
   expect(mocks.invoke).not.toHaveBeenCalled();expect(mocks.extractUpdate).not.toHaveBeenCalled();
 });
 it("generic untruncated text with no complete source remains unflagged",()=>{
    const r=revisaoDaCuradoria({...fixture,objetivo:"Apoiar projetos."},rodadas,linhas.filter(l=>l.campo!=="objetivo"));
    expect(r.itens.objetivo).toMatchObject({situacao:"conteudo",critico:false});
 });
 it("structured eligibility and missing/cut objective cannot load automatically",async()=>{
   const rows=linhas.map(l=>l.campo==="objetivo"?{...l,valor:"Apoiar projetos..."}:l.campo==="quem_pode"?{...l,valor:JSON.stringify({texto:elegivel,participantes:[{papel:"executora"}]})}:l);
   await open(fixture,rows);
   expect(field("campo-objetivo")).toBe("");expect(field("campo-quem_pode")).toBe("");
   expect(mocks.invoke).not.toHaveBeenCalled();expect(mocks.update).not.toHaveBeenCalled();
   expect(document.body.textContent).toContain("Texto incompleto enviado pelo Hermes");
 });
 it("candidate read-model already populated, all six text fields and title visible without AI; objective expanded",async()=>{
   await open({...fixture,...f});
   expect(field("campo-objetivo")).toBe(objetivo);
   expect(document.querySelector('[data-campo="objetivo"]')?.closest("details")?.open).toBe(true);
   expect(document.body.textContent).toContain(f.titulo);
   expect(mocks.invoke).not.toHaveBeenCalled();expect(mocks.update).not.toHaveBeenCalled();
 });
 it.each(["verified","missing","stale","incomplete","structured","lowconfidence","wrongdoc","superseded"] as const)("keep original on %s evidence",async(mode)=>{
   const rows=linhas.map(l=>l.campo!=="objetivo"?l:mode==="missing"?{...l,pagina:null,trecho_origem:null}:mode==="incomplete"?{...l,valor:"Apoiar pesquisas..."}:mode==="structured"?{...l,valor:JSON.stringify({texto:objetivo,participantes:[]})}:mode==="lowconfidence"?{...l,confianca:"baixa"}:mode==="wrongdoc"?{...l,documento_id:"wrong"}:mode==="superseded"?{...l,valor:JSON.stringify({texto:objetivo,superado:true})}:l);
   const row=mode==="verified"?{...partial,verificado_em:"2026-12-24T00:00:00Z"}:partial;
   await open(row,rows,mode==="stale"?[doc,{...doc,id:"ret",tipo:"retificacao",publicado_em:"2026-12-24"}]:[doc]);
   expect(field("campo-objetivo")).toBe(partial.objetivo);
   expect(button("Aprovar e publicar")?.disabled).toBe(true);
   expect(mocks.invoke).not.toHaveBeenCalled();expect(mocks.update).not.toHaveBeenCalled();
 });
 it("review click then mock save retains complete candidate",async()=>{
   await open(partial);
   const btn=[...document.querySelectorAll("button")].find(b=>b.textContent?.startsWith("Revisar sugestões selecionadas"));
   expect(btn).toBeDefined();
   await act(async()=>btn?.click());
   expect(document.querySelector('[data-campo="objetivo"]')?.getAttribute("data-situacao")).toBe("revisada");
   expect(mocks.update).not.toHaveBeenCalled();
   await act(async()=>button("Salvar como em revisão")?.click());
   await wait(()=>expect(mocks.update).toHaveBeenCalledWith(expect.objectContaining({objetivo})));
   expect(mocks.invoke).not.toHaveBeenCalled();
 });
 it("dispensing provisional objective cannot publish truncated original",async()=>{
   await open(partial);
   const scope=document.querySelector('[data-campo="objetivo"]')!;
   const btn=[...scope.querySelectorAll("button")].find(b=>b.textContent?.trim()==="Dispensar sugestão");
   expect(btn).toBeDefined();
   await act(async()=>btn?.click());
   expect(field("campo-objetivo")).toBe(partial.objetivo);
   expect(button("Aprovar e publicar")?.disabled).toBe(true);
   expect(mocks.update).not.toHaveBeenCalled();expect(mocks.invoke).not.toHaveBeenCalled();
 });
 async function editObjective(value:string) {
    const el=document.getElementById("campo-objetivo") as HTMLTextAreaElement;
    const set=Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,"value")?.set;
    await act(async()=>{set?.call(el,value); el.dispatchEvent(new Event("input",{bubbles:true}));});
 }
 it("one appended space cannot bypass explicit objective review",async()=>{
    await open(partial);
    await editObjective(objetivo+" ");
    expect(field("campo-objetivo")).toBe(objetivo+" ");
    expect(button("Aprovar e publicar")?.disabled).toBe(true);
    await act(async()=>button("Salvar como em revisão")?.click());
    await wait(()=>expect(mocks.update).toHaveBeenCalled());
    expect(mocks.update.mock.calls[0][0]).not.toHaveProperty("objetivo");
 });
 it("manual whitespace remains invalid even after review attempt",async()=>{
    await open(partial);
    await editObjective("   ");
    expect(field("campo-objetivo")).toBe("   ");
    const b=[...document.querySelectorAll("button")].find(b=>b.textContent?.startsWith("Revisar sugestões selecionadas"));
    if(b) await act(async()=>b.click());
    expect(button("Aprovar e publicar")?.disabled).toBe(true);
 });
 it("late retification invalidates reviewed stage; do not send old objective",async()=>{
    await open(partial);
    const b=[...document.querySelectorAll("button")].find(b=>b.textContent?.startsWith("Revisar sugestões selecionadas"))!;
    await act(async()=>b.click());
    expect(document.querySelector('[data-campo="objetivo"]')?.getAttribute("data-situacao")).toBe("revisada");
    const docs=[doc,{...doc,id:"ret",tipo:"retificacao",publicado_em:"2026-12-24"}];
    mocks.tabelas.oe_documento=docs;
    await act(async()=>qc?.setQueryData(["oe-docs",fixture.id],docs));
    await wait(()=>expect(button("Aprovar e publicar")?.disabled).toBe(true));
    await act(async()=>button("Salvar como em revisão")?.click());
    await wait(()=>expect(mocks.update).toHaveBeenCalled());
    expect(mocks.update.mock.calls[0][0]).not.toHaveProperty("objetivo");
 });
 it("changed extraction preserves typed text and requires new review",async()=>{
    await open(partial);
    await editObjective(objetivo+" Revisão humana.");
    const altered=linhas.map(l=>l.campo==="objetivo"?{...l,id:"new-obj",valor:objetivo+" Novo texto."}:l);
    mocks.tabelas.oe_extracao=altered;
    await act(async()=>qc?.setQueryData(["oe-extracoes",fixture.id],altered));
    await wait(()=>expect(button("Aprovar e publicar")?.disabled).toBe(true));
    expect(field("campo-objetivo")).toBe(objetivo+" Revisão humana.");
    expect(mocks.update).not.toHaveBeenCalled();expect(mocks.invoke).not.toHaveBeenCalled();
 });
 it("verified stage may explicitly publish through mocked mutation and mark only its extraction",async()=>{
    const current=linhas.find(l=>l.campo==="objetivo")!;
    await open(partial,[...linhas,{...current,id:"old-obj",created_at:"2026-12-01T00:00:00Z",valor:"Objetivo anterior."}]);
    const b=[...document.querySelectorAll("button")].find(b=>b.textContent?.startsWith("Revisar sugestões selecionadas"))!;
    await act(async()=>b.click());
    expect(button("Aprovar e publicar")?.disabled).toBe(false);
    await act(async()=>button("Aprovar e publicar")?.click());
    await wait(()=>expect(mocks.update).toHaveBeenCalledWith(expect.objectContaining({objetivo,status_curadoria:"publicado"})));
    await wait(()=>expect(mocks.extractIds).toHaveBeenCalledWith(current.id));
    expect(mocks.extractIds).not.toHaveBeenCalledWith("old-obj");
    expect(mocks.invoke).not.toHaveBeenCalled();
 });
 it("review invalidated by docs refetch error; recovery requires review again",async()=>{
    await open(partial);
    const b=[...document.querySelectorAll("button")].find(b=>b.textContent?.startsWith("Revisar sugestões selecionadas"))!;
    await act(async()=>b.click());
    expect(button("Aprovar e publicar")?.disabled).toBe(false);
    mocks.erros.oe_documento=new Error("Falha simulada");
    await act(async()=>{await qc?.refetchQueries({queryKey:["oe-docs",fixture.id]});});
    await wait(()=>expect(button("Aprovar e publicar")?.disabled).toBe(true));
    delete mocks.erros.oe_documento;
    await act(async()=>{await qc?.refetchQueries({queryKey:["oe-docs",fixture.id]});});
    await wait(()=>expect(field("campo-objetivo")).toBe(objetivo));
    expect(button("Aprovar e publicar")?.disabled).toBe(true);
    expect(mocks.update).not.toHaveBeenCalled();expect(mocks.invoke).not.toHaveBeenCalled();
 });
 it("first docs request missing then recovery can stage untouched truncated field",async()=>{
    mocks.erros.oe_documento=new Error("Falha simulada");
    await open(partial);
    expect(field("campo-objetivo")).toBe(partial.objetivo);
    delete mocks.erros.oe_documento;
    await act(async()=>{await qc?.refetchQueries({queryKey:["oe-docs",fixture.id]});});
    await wait(()=>expect(field("campo-objetivo")).toBe(objetivo));
    expect(button("Aprovar e publicar")?.disabled).toBe(true);
 });
 it("human edit before docs arrive is preserved",async()=>{
    mocks.erros.oe_documento=new Error("Falha simulada");
    await open(partial);
    await editObjective("Minha revisão manual.");
    delete mocks.erros.oe_documento;
    await act(async()=>{await qc?.refetchQueries({queryKey:["oe-docs",fixture.id]});});
    expect(field("campo-objetivo")).toBe("Minha revisão manual.");
    expect(mocks.update).not.toHaveBeenCalled();expect(mocks.invoke).not.toHaveBeenCalled();
 });
 it("all mapped candidate text fields, deadline and value display in the prepared read model; areas kept in state only",async()=>{
    mocks.role="icca_admin";
    await open({...fixture,...f});
    for(const [id,val] of [["campo-objetivo",objetivo],["campo-quem_pode",elegivel],["campo-recursos",recurso],["campo-requisitos_ies",requisito],["campo-contrapartida",contra],["resumo-tldr",resumo]]) expect(field(id)).toBe(val);
    expect(document.querySelector('[data-campo="abrangencia"] button')?.textContent).toContain("Nacional");
    expect(document.querySelector('[data-campo="restricao_ies"] button')?.textContent).toContain("Não analisado");
    for (const c of ["objetivo","quem_pode","recursos","requisitos_ies","contrapartida","resumo_tldr"]) expect(document.querySelector('[data-campo="'+c+'"]')?.getAttribute("data-situacao")).toBe("ficha");
    await wait(()=>expect(document.querySelector('[data-bloco="prazos"]')?.textContent).toContain("31/03/2027"));
    expect(document.querySelector('[data-bloco="prazos"]')?.textContent).toContain("23:59");
    expect((document.getElementById("valor-reais") as HTMLInputElement).value).toBe("3000000");
    expect(document.getElementById("campo-areas")).toBeNull();
    expect(mocks.invoke).not.toHaveBeenCalled();expect(mocks.update).not.toHaveBeenCalled();
    await act(async()=>button("Salvar como em revisão")?.click());
    await wait(()=>expect(mocks.update).toHaveBeenCalled());
    expect(mocks.update.mock.calls[0][0]).toMatchObject({areas:f.areas});
    expect(mocks.update.mock.calls[0][0]).not.toHaveProperty("valor_total_reais");
 });
 it("candidate pending-only: areas and numeric total do not auto-map; evidence-based national and deadline limits",async()=>{
    mocks.role="icca_admin";
    await open(fixture);
    expect((document.getElementById("valor-reais") as HTMLInputElement).value).toBe("");
    expect(document.getElementById("campo-areas")).toBeNull();
    const r=revisaoDaCuradoria(fixture,rodadas,linhas);
    expect(r.itens.abrangencia.valorProposto).toBeNull(); // official regional evidence lacks literal accepted by existing heuristic
    expect(r.itens.restricao_ies.valorProposto).toBeNull(); // final candidate faithfully avoids unsupported universal prohibition
    expect(r.prazos.find(p=>p.rotulo==="Prazo de submissão")?.exibicao).toContain("23:59");
    expect(r.prazos.find(p=>p.rotulo==="Horário limite da submissão")?.exibicao).toBe("23:59");
    expect(CAMPOS_LIDOS).not.toContain("valor_total");expect(CAMPOS_LIDOS).not.toContain("prazo_recurso");
    expect(CAMPOS_REVISAO.some(c=>c.campo==="areas" as never)).toBe(false);
    expect(button("Aprovar e publicar")?.disabled).toBe(true); // pending objective blank until explicit review
    expect(mocks.invoke).not.toHaveBeenCalled();expect(mocks.update).not.toHaveBeenCalled();
 });
});
