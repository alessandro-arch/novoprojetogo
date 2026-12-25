import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useMutation, useQuery } from "@tanstack/react-query";
import { AlertTriangle, ExternalLink, Loader2, Sparkles, Undo2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import FonteBadge from "@/components/operon/FonteBadge";
import AbrangenciaBadge from "@/components/operon/AbrangenciaBadge";
import ContrapartidasEstruturadas from "./ContrapartidasEstruturadas";
import { PropostasElegibilidadeLista } from "./PropostasElegibilidade";
import { gerarSugestoes, type CampoIA, type SugestoesIA } from "@/lib/operon-ia";
import { ROTULO_RESTRICAO } from "@/lib/operon-v21";
import { urlSegura, type LinhaExtracaoElegibilidade } from "@/lib/operon-propostas-elegibilidade";
import {
  avaliar, dadosDaLinha, evidenciaDaLinha, pendenciasDaFicha, cortado, curadoAtual, defCampo, lacunasDaFicha, linhasDaIA, ROTULO_STATUS, SECOES, separarVigentes, usarSelecionadas,
  type Avaliacao, type Destino, type DocumentoFicha, type EditalFicha, type EmUso, type LinhaFicha, type RodadaFicha, type SecaoId,
} from "@/lib/operon-ficha-propostas";

const STATUS_EDITAL: Record<string, string> = { rascunho: "Rascunho", em_revisao: "Em revisão" };
const TODAS = "__todas__";
const dia = (iso: string | null, hora = false) => iso ? new Date(iso).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", year: "numeric", ...(hora ? { hour: "2-digit", minute: "2-digit" } : {}) }) : "não informado";
const CURADO_DA_SECAO: Partial<Record<SecaoId, { destino: Destino; rotulo: string }[]>> = {
  resumo_tldr: [{ destino: "resumo_tldr", rotulo: "Resumo" }],
  requisitos_ies: [{ destino: "requisitos_ies", rotulo: "Da Instituição de Ensino Superior" }],
  restricao_ies: [{ destino: "restricao_ies", rotulo: "Restrição para IES" }],
  contrapartida: [{ destino: "contrapartida", rotulo: "Contrapartida (texto da ficha)" }],
  textos: [{ destino: "objetivo", rotulo: "Objetivo" }, { destino: "quem_pode", rotulo: "Quem pode participar" }, { destino: "recursos", rotulo: "Recursos" }],
};

function Evidencia({ a, documentos }: { a: Avaliacao; documentos: DocumentoFicha[] }) {
  const l = a.linha;
  const doc = documentos.find(d => d.id === l.documento_id && d.edital_id === l.edital_id);
  const url = urlSegura(doc?.url) ?? urlSegura(l.url_origem);
  return <div className="space-y-1 rounded-lg border border-border p-3">
    <p className="text-xs font-medium text-muted-foreground">Evidência</p>
    {evidenciaDaLinha(l)
      ? <blockquote className="whitespace-pre-line break-words border-l-2 border-border pl-2 text-sm text-muted-foreground">{evidenciaDaLinha(l)}</blockquote>
      : <p className="text-sm text-foreground">Sem trecho de origem. Confira o documento antes de usar.</p>}
    {dadosDaLinha(l)?.item != null && <p className="text-xs text-muted-foreground">Seção/item: {String(dadosDaLinha(l)!.item)}</p>}
    <p className="text-xs text-muted-foreground">{l.pagina ? `Página ${l.pagina}` : "Página não informada"}{doc ? `, ${doc.rotulo}, versão ${doc.versao}` : ""}</p>
    {url
      ? <a href={url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs font-medium text-primary underline underline-offset-2 break-all">Abrir o documento oficial<ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" /></a>
      : <p className="text-xs text-muted-foreground">{a.origem === "ia" ? "Trecho extraído pela IA do documento do edital." : "Sem documento vinculado."}</p>}
  </div>;
}

function CartaoProposta({ a, documentos, marcada, emUso, onMarcar }: { a: Avaliacao; documentos: DocumentoFicha[]; marcada: boolean; emUso: boolean; onMarcar: (v: boolean) => void }) {
  const l = a.linha, id = `usar-${l.id}`;
  return <article className="space-y-3 rounded-xl border border-border p-3" aria-label={`Proposta: ${a.def.rotulo}`}>
    <div className="flex flex-wrap items-center gap-2">
      <p className="mr-auto text-sm font-semibold text-foreground">{a.def.rotulo}</p>
      <Badge variant="outline">{a.origem === "ia" ? "Sugerido pela IA" : "Proposta do Hermes"}</Badge>
      <Badge variant={l.status === "pendente" ? "default" : "secondary"}>{emUso ? "Em uso nesta revisão, não aprovada" : ROTULO_STATUS[l.status] ?? l.status}</Badge>
    </div>
    <div className="grid gap-3 md:grid-cols-2">
      <div className="space-y-1 rounded-lg bg-muted p-3">
        <p className="text-xs font-medium text-muted-foreground">Valor proposto</p>
        <p className="whitespace-pre-line break-words text-sm font-medium text-foreground">{a.exibicao}</p>
        <p className="text-xs text-muted-foreground">{[l.confianca && `Confiança ${l.confianca}`, a.origem === "hermes" && `enviada em ${dia(l.created_at)}`].filter(Boolean).join(", ")}</p>
      </div>
      <Evidencia a={a} documentos={documentos} />
    </div>
    {dadosDaLinha(l)?.por_papel && typeof dadosDaLinha(l)!.por_papel === "object" && <div className="space-y-1 rounded-lg border border-border p-3 text-sm"><p className="font-medium">Restrições por papel, não gerais</p>{Object.entries(dadosDaLinha(l)!.por_papel as Record<string, unknown>).map(([papel, valor]) => <p key={papel}>{papel}: {ROTULO_RESTRICAO[String(valor)] ?? String(valor)}</p>)}</div>}
    {dadosDaLinha(l) && <details className="rounded-lg border border-border p-2 text-sm"><summary className="cursor-pointer">Detalhes da proposta: papéis, condições e histórico original</summary><pre className="mt-2 max-h-64 overflow-auto whitespace-pre-wrap break-words text-xs">{JSON.stringify(dadosDaLinha(l), null, 2)}</pre></details>}
    {a.avisos.map(t => <p key={t} className="flex gap-2 rounded-lg border border-warning/40 bg-warning-light p-2 text-sm text-foreground"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden="true" />{t}</p>)}
    {a.selecionavel && !emUso
      ? <div className="flex items-start gap-2"><Checkbox id={id} checked={marcada} onCheckedChange={v => onMarcar(v === true)} className="mt-0.5" /><Label htmlFor={id} className="font-normal leading-snug">Selecionar esta sugestão para {a.def.rotulo}</Label></div>
      : <p className="text-sm text-muted-foreground">{emUso ? "Já está em uso nesta revisão." : a.motivo}</p>}
  </article>;
}

/** Ficha de um edital com as propostas vigentes. Tudo fica em memória: não há escrita, aprovação nem publicação nesta tela. */
export function FichaPropostasView({ edital, linhas, rodadas, documentos, curador, gerar = gerarSugestoes }: {
  edital: EditalFicha; linhas: LinhaFicha[]; rodadas: RodadaFicha[]; documentos: DocumentoFicha[]; curador: string;
  gerar?: (editalId: string, sobrescrever: boolean) => Promise<{ propostas?: SugestoesIA }>;
}) {
  const { toast } = useToast();
  const { vigentes, superadas } = useMemo(() => separarVigentes(linhas), [linhas]);
  const [ia, setIa] = useState<LinhaFicha[]>([]);
  const [marcadas, setMarcadas] = useState<Partial<Record<Destino, string>>>({});
  const [emUso, setEmUso] = useState<EmUso[]>([]);
  const avaliacoes = useMemo(() => [...vigentes, ...ia].filter(l => !["estruturado", "resumo_coletor"].includes(defCampo(l.campo).papel)).map(l => avaliar(l, edital, rodadas, vigentes)), [vigentes, ia, edital, rodadas]);
  const lacunas = useMemo(() => lacunasDaFicha(edital, rodadas, vigentes), [edital, rodadas, vigentes]);
  const pendencias = useMemo(() => pendenciasDaFicha(edital, rodadas, linhas), [edital, rodadas, linhas]);
  const lacunasIA = lacunas.flatMap(l => l.campoIA && !ia.some(i => defCampo(i.campo).secao === l.secao) ? [l.campoIA] : []);
  const nMarcadas = Object.values(marcadas).filter(Boolean).length;
  const comEdital = (l: LinhaFicha): LinhaExtracaoElegibilidade => ({ ...l, oe_edital: { ...edital, oe_documento: documentos } });
  const classificacoes = vigentes.filter(l => l.campo === "elegibilidade_participante" && l.status === "pendente").map(comEdital);
  const contrapartidas = linhas.filter(l => l.campo === "contrapartida_estruturada").map(comEdital);

  const iaMut = useMutation({
    mutationFn: async (novaAnalise: boolean) => ({ novaAnalise, r: await gerar(edital.id, novaAnalise) }),
    onSuccess: ({ novaAnalise, r }) => {
      const novas = linhasDaIA(edital.id, r.propostas ?? {}, novaAnalise ? null : lacunasIA as CampoIA[]);
      setIa(atual => [...atual.filter(a => !novas.some(n => n.id === a.id)), ...novas]);
      toast({ title: novas.length ? `${novas.length} sugestão(ões) da IA para revisar` : "A IA não trouxe sugestões para esta ficha", description: "Nada foi salvo, aprovado ou publicado." });
    },
    onError: (e: Error) => toast({ title: "Não foi possível gerar com IA", description: e.message, variant: "destructive" }),
  });
  const usar = (todas = false) => {
    const ids = todas ? avaliacoes.filter(a => a.selecionavel && a.origem === "hermes" && !emUso.some(e => e.destino === a.def.destino)).map(a => a.linha.id) : Object.values(marcadas).filter((v): v is string => !!v);
    const r = usarSelecionadas(avaliacoes, ids, emUso);
    setEmUso(r.emUso); setMarcadas({});
    toast({ title: `${r.emUso.length - emUso.length} sugestão(ões) levada(s) para a revisão`, description: r.recusadas.length ? `${r.recusadas.length} não pôde ser usada: ${r.recusadas[0].motivo}` : "Nada foi salvo, aprovado ou publicado. As propostas continuam aguardando revisão." });
  };

  const curado = (destino: Destino, rotulo: string) => {
    const uso = emUso.find(e => e.destino === destino);
    const atual = curadoAtual(destino, edital, rodadas);
    return <div key={destino} className="space-y-1 rounded-lg border border-border p-3">
      <p className="text-xs font-medium text-muted-foreground">{rotulo}: conteúdo da ficha hoje</p>
      <p className="whitespace-pre-line break-words text-sm text-foreground">{atual ? (destino === "restricao_ies" ? ROTULO_RESTRICAO[atual] ?? atual : atual) : "Em branco"}</p>
      {atual && cortado(atual) && <p className="text-xs text-muted-foreground">Texto cortado na coleta, ainda não curado.</p>}
      {uso && <div className="mt-2 space-y-1 rounded-lg border border-primary/30 bg-primary/5 p-2">
        <p className="text-xs font-medium text-foreground">Sugestão em uso nesta revisão ({uso.origem === "ia" ? "IA" : "Hermes"}), não salva</p>
        <p className="whitespace-pre-line break-words text-sm text-foreground">{uso.exibicao}</p>
        <Button size="sm" variant="ghost" className="h-auto px-0" onClick={() => setEmUso(a => a.filter(e => e.destino !== destino))}><Undo2 className="mr-1 h-3 w-3" aria-hidden="true" />Desfazer</Button>
      </div>}
    </div>;
  };
  const corpo = (secao: SecaoId) => {
    const daSecao = avaliacoes.filter(a => a.def.secao === secao);
    const antigas = superadas.filter(l => defCampo(l.campo).secao === secao && defCampo(l.campo).papel !== "estruturado");
    const lac = lacunas.filter(l => l.secao === secao);
    return <>
      {CURADO_DA_SECAO[secao]?.map(c => curado(c.destino, c.rotulo))}
      {secao === "abrangencia" && <div className="space-y-1 rounded-lg border border-border p-3"><p className="text-xs font-medium text-muted-foreground">Abrangência: conteúdo da ficha hoje</p><AbrangenciaBadge abrangencia={edital.abrangencia} curadoria />
        {emUso.filter(e => e.destino === "abrangencia").map(e => <p key={e.linhaId} className="text-sm text-foreground">Sugestão em uso nesta revisão, não salva: {e.exibicao}</p>)}
        <p className="text-xs text-muted-foreground">Sem evidência explícita, a abrangência é desconhecida, nunca nacional por omissão.</p></div>}
      {secao === "cronograma" && <div className="space-y-2 rounded-lg border border-border p-3">
        <p className="text-xs font-medium text-muted-foreground">Cronograma: conteúdo da ficha hoje</p>
        <p className="text-sm text-foreground">Publicação: {dia(edital.publicado_em)}</p>
        {rodadas.length ? rodadas.map((r, i) => <p key={r.id} className="text-sm text-foreground">Rodada {i + 1}: abertura {dia(r.abertura)}, prazo {dia(r.prazo_fim, true)}, resultado {dia(r.resultado_em)}</p>)
          : <p className="text-sm text-foreground">Nenhuma rodada registrada.</p>}
        {emUso.filter(e => ["publicado_em", "prazo_fim", "hora_declarada", "resultado_em", "rodadas"].includes(e.destino)).map(e =>
          <p key={e.linhaId} className="whitespace-pre-line text-sm text-foreground">Em uso nesta revisão, não salvo: {e.rotulo}, {e.exibicao} <Button size="sm" variant="link" className="h-auto p-0" onClick={() => setEmUso(a => a.filter(x => x.linhaId !== e.linhaId))}>Desfazer</Button></p>)}
      </div>}
      {secao === "matriz" && (classificacoes.length
        ? <PropostasElegibilidadeLista linhas={classificacoes} curador={curador} />
        : null)}
      {secao === "contrapartida" && <ContrapartidasEstruturadas linhas={contrapartidas} curador={curador} />}
      {daSecao.map(a => <CartaoProposta key={a.linha.id} a={a} documentos={documentos} emUso={emUso.some(e => e.linhaId === a.linha.id)}
        marcada={!!a.def.destino && marcadas[a.def.destino] === a.linha.id}
        onMarcar={v => a.def.destino && setMarcadas(m => ({ ...m, [a.def.destino!]: v ? a.linha.id : undefined }))} />)}
      {lac.map(l => <p key={l.rotulo} className="rounded-lg border border-dashed border-border p-3 text-sm text-foreground"><span className="font-medium">Lacuna em {l.rotulo}.</span> {l.motivo}</p>)}
      {!daSecao.length && !lac.length && secao !== "matriz" && secao !== "contrapartida" && <p className="text-sm text-muted-foreground">Sem proposta do Hermes para esta parte.</p>}
      {superadas.filter(l => defCampo(l.campo).secao === secao && defCampo(l.campo).papel === "estruturado").length > 0 && secao === "matriz" && <details className="rounded-lg border border-border p-3 text-sm"><summary className="cursor-pointer">Histórico de classificações superadas</summary>{superadas.filter(l => l.campo === "elegibilidade_participante").map(l => <div key={l.id} className="mt-2 space-y-2"><Badge variant="secondary">Superada, somente histórico</Badge><CartaoProposta a={avaliar(l, edital, rodadas)} documentos={documentos} marcada={false} emUso={false} onMarcar={() => {}} /><pre className="max-h-64 overflow-auto whitespace-pre-wrap break-words text-xs">{l.valor}</pre></div>)}</details>}
      {vigentes.filter(l => defCampo(l.campo).secao === secao && defCampo(l.campo).papel === "estruturado" && l.status !== "pendente").map(l => <div key={l.id} className="rounded-lg border border-border p-3"><Badge variant="secondary">{ROTULO_STATUS[l.status] ?? l.status} — somente leitura</Badge><pre className="max-h-64 overflow-auto whitespace-pre-wrap break-words text-xs">{l.valor}</pre><p className="text-xs text-muted-foreground">Revisor: {l.revisado_por ?? "não informado"}; data: {dia(l.revisado_em ?? null)}</p></div>)}
      {antigas.length > 0 && <details className="rounded-lg border border-border p-3 text-sm"><summary className="cursor-pointer font-medium">Versões anteriores, fora da revisão corrente ({antigas.length})</summary>
        <ul className="mt-2 space-y-2">{antigas.map(l => <li key={l.id}><CartaoProposta a={avaliar(l, edital, rodadas)} documentos={documentos} marcada={false} emUso={false} onMarcar={() => {}} /></li>)}</ul></details>}
    </>;
  };

  return <div className="space-y-4">
    <Card>
      <CardHeader className="space-y-2">
        <div className="flex flex-wrap items-center gap-2"><FonteBadge slug={edital.oe_fonte?.slug} nome={edital.oe_fonte?.nome} /><Badge variant="outline">{STATUS_EDITAL[edital.status_curadoria] ?? edital.status_curadoria}</Badge>{edital.numero && <span className="text-xs text-muted-foreground">{edital.numero}</span>}</div>
        <CardTitle className="text-base leading-snug">{edital.titulo}</CardTitle>
        {urlSegura(edital.url_oficial) && <a href={urlSegura(edital.url_oficial)!} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-sm text-primary underline underline-offset-2">Página oficial do edital<ExternalLink className="h-3 w-3" aria-hidden="true" /></a>}
      </CardHeader>
      <CardContent className="space-y-3">
        <p className="text-sm text-foreground">{vigentes.length} proposta(s) vigente(s) do Hermes carregada(s) ao abrir a ficha, {superadas.length} anterior(es) fora da revisão corrente, {lacunas.length} lacuna(s).</p>
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => usar(true)} disabled={!avaliacoes.some(a => a.selecionavel && a.origem === "hermes" && !emUso.some(e => e.destino === a.def.destino))}>Usar todas as sugestões válidas</Button>
          <Button onClick={() => usar()} disabled={!nMarcadas}>Usar sugestões selecionadas{nMarcadas ? ` (${nMarcadas})` : ""}</Button>
          <Button variant="outline" disabled={!lacunasIA.length || iaMut.isPending} onClick={() => iaMut.mutate(false)}>
            {iaMut.isPending ? <Loader2 className="mr-1 h-4 w-4 animate-spin" aria-hidden="true" /> : <Sparkles className="mr-1 h-4 w-4" aria-hidden="true" />}Gerar com IA para as lacunas{lacunasIA.length ? ` (${lacunasIA.length})` : ""}
          </Button>
          <AlertDialog>
            <AlertDialogTrigger asChild><Button variant="ghost" disabled={iaMut.isPending}>Solicitar nova análise com IA</Button></AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader><AlertDialogTitle>Solicitar nova análise com IA?</AlertDialogTitle>
                <AlertDialogDescription>A IA relê o documento do edital e traz sugestões também para os campos que já têm proposta do Hermes. As sugestões aparecem ao lado das propostas, não substituem o conteúdo da ficha e não são salvas.</AlertDialogDescription></AlertDialogHeader>
              <AlertDialogFooter><AlertDialogCancel>Cancelar</AlertDialogCancel><AlertDialogAction onClick={() => iaMut.mutate(true)}>Solicitar nova análise</AlertDialogAction></AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
        <p className="text-xs text-muted-foreground">Usar uma sugestão só a leva para esta revisão em tela: não aprova a proposta, não substitui conteúdo já curado, não grava e não publica. {!lacunasIA.length && "Sem lacunas para a IA complementar agora."}</p>
        {emUso.length > 0 && <p role="status" className="rounded-lg border border-primary/30 bg-primary/5 p-2 text-sm text-foreground">{emUso.length} sugestão(ões) em uso nesta revisão: {emUso.map(e => e.rotulo).join(", ")}. Nada foi salvo.</p>}
      </CardContent>
    </Card>
    {pendencias.length > 0 && <section aria-label="Pendências que exigem revisão humana" className="space-y-2 rounded-xl border border-warning/40 bg-warning-light p-4"><h3 className="text-sm font-semibold">Pendências que exigem revisão humana</h3><ul className="space-y-1 text-sm">{pendencias.map(t => <li key={t}>{t}</li>)}</ul></section>}
    {SECOES.filter(s => s.id !== "outros" || avaliacoes.some(a => a.def.secao === "outros")).map(s => <Card key={s.id}>
      <CardHeader><CardTitle className="text-base">{s.titulo}</CardTitle></CardHeader>
      <CardContent className="space-y-3">{corpo(s.id)}</CardContent>
    </Card>)}
  </div>;
}

const CAMPOS_EDITAL = "id, numero, ano, titulo, status_curadoria, situacao, url_oficial, publicado_em, objetivo, recursos, quem_pode, contrapartida, requisitos_ies, restricao_ies, abrangencia, resumo_tldr, oe_fonte(slug, nome)";

/** Leitura real, somente consulta, dos rascunhos de qualquer fonte e das propostas do edital aberto. */
export default function FichaPropostas() {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const fonte = params.get("fonte") ?? TODAS;
  const definir = (k: string, v: string | null) => setParams(p => { const n = new URLSearchParams(p); if (v) n.set(k, v); else n.delete(k); if (k === "fonte") n.delete("edital"); return n; }, { replace: true });
  const editaisQ = useQuery({
    queryKey: ["oe-previa-rascunhos", user?.id], enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase.from("oe_edital").select(CAMPOS_EDITAL).in("status_curadoria", ["rascunho", "em_revisao"]).order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as unknown as EditalFicha[];
    },
  });
  const editais = editaisQ.data ?? [];
  const fontes = [...new Map(editais.flatMap(e => e.oe_fonte ? [[e.oe_fonte.slug, e.oe_fonte.nome] as const] : [])).entries()].sort((a, b) => a[1].localeCompare(b[1]));
  const filtrados = editais.filter(e => fonte === TODAS || e.oe_fonte?.slug === fonte);
  const edital = filtrados.find(e => e.id === params.get("edital")) ?? filtrados[0];
  const fichaQ = useQuery({
    queryKey: ["oe-previa-ficha", user?.id, edital?.id], enabled: !!user && !!edital,
    queryFn: async () => {
      const [x, r, d] = await Promise.all([
        supabase.from("oe_extracao").select("id, edital_id, campo, valor, trecho_origem, url_origem, documento_id, pagina, confianca, status, created_at, revisado_por, revisado_em").eq("edital_id", edital!.id).order("created_at", { ascending: true }),
        supabase.from("oe_rodada").select("id, edital_id, ordem, abertura, prazo_fim, resultado_em, texto_original").eq("edital_id", edital!.id).order("ordem", { ascending: true }),
        supabase.from("oe_documento").select("id, edital_id, rotulo, tipo, url, versao, formato").eq("edital_id", edital!.id),
      ]);
      const erro = x.error ?? r.error ?? d.error;
      if (erro) throw erro;
      return { linhas: (x.data ?? []) as unknown as LinhaFicha[], rodadas: (r.data ?? []) as unknown as RodadaFicha[], documentos: (d.data ?? []) as unknown as DocumentoFicha[] };
    },
  });
  const erro = (refazer: () => void) => <div role="alert" className="space-y-2 rounded-xl border border-destructive/50 p-4 text-sm text-foreground">
    <p>Não foi possível ler os dados. Confira se a sua conta tem acesso de curadoria.</p><Button size="sm" variant="outline" onClick={refazer}>Tentar de novo</Button></div>;
  if (editaisQ.isLoading) return <p className="flex items-center gap-2 text-sm text-muted-foreground" role="status"><Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />Carregando rascunhos</p>;
  if (editaisQ.isError) return erro(() => editaisQ.refetch());
  return <div className="space-y-4">
    <div className="grid gap-3 sm:grid-cols-[minmax(0,14rem)_minmax(0,1fr)]">
      <div className="space-y-1"><Label htmlFor="ficha-fonte">Fonte</Label>
        <Select value={fonte} onValueChange={v => definir("fonte", v === TODAS ? null : v)}><SelectTrigger id="ficha-fonte"><SelectValue /></SelectTrigger>
          <SelectContent><SelectItem value={TODAS}>Todas as fontes</SelectItem>{fontes.map(([slug, nome]) => <SelectItem key={slug} value={slug}>{nome}</SelectItem>)}</SelectContent></Select></div>
      <div className="space-y-1"><Label htmlFor="ficha-edital">Edital em rascunho ou em revisão ({filtrados.length})</Label>
        <Select value={edital?.id ?? ""} onValueChange={v => definir("edital", v)}><SelectTrigger id="ficha-edital" className="h-auto min-h-10 text-left [&>span]:line-clamp-2"><SelectValue placeholder="Nenhum edital" /></SelectTrigger>
          <SelectContent className="max-w-[calc(100vw-2rem)]">{filtrados.map(e => <SelectItem key={e.id} value={e.id}>{[e.oe_fonte?.nome, e.numero].filter(Boolean).join(" ")}: {e.titulo}</SelectItem>)}</SelectContent></Select></div>
    </div>
    {!edital ? <p className="text-sm text-muted-foreground">Nenhum edital em rascunho ou em revisão nesta fonte.</p>
      : fichaQ.isLoading ? <p className="flex items-center gap-2 text-sm text-muted-foreground" role="status"><Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />Carregando propostas do Hermes</p>
      : fichaQ.isError || !fichaQ.data ? erro(() => fichaQ.refetch())
      : <FichaPropostasView key={edital.id} edital={edital} {...fichaQ.data} curador={user?.user_metadata?.full_name || user?.email || "Curadoria"} />}
  </div>;
}
