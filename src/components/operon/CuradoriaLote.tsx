import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Archive, ExternalLink, Link2, Loader2, Send } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/hooks/use-toast";
import { useModoVisualizacao } from "@/lib/view-as";
import FonteBadge from "@/components/operon/FonteBadge";
import { oe, fmtData, rodadaVigente, SITUACOES, StatusCuradoriaBadge, semNumero, type EditalRow } from "@/pages/editais/CuradoriaPage";
import { CAMPOS_LIDOS, type CampoRevisao } from "@/lib/operon-curadoria-revisao";
import type { LinhaFicha } from "@/lib/operon-ficha-propostas";
import { acompanhamentoConfirmado } from "@/lib/operon-curadoria-state";
import { MSG_PREVIA_ISOLADA, previaIsolada } from "@/lib/operon-previa-isolada";
import { DOSSIE } from "@/lib/operon-proximo-lote";
import ProximoLotePrevia from "@/components/operon/ProximoLotePrevia";
import {
  filaDoLote, marcacoesDoLote, NA_FILA, PAPEL_FONTE, payloadArquivamento, payloadPublicacao, podeArquivarEmLote, podePublicarEmLote, principalDoPar, ressalvasDoLote,
  ROTULO_GRUPO, ROTULO_ORIGEM, ROTULO_TEMA, type AnaliseLote, type DecisoesPares, type GrupoFila,
} from "@/lib/operon-curadoria-lote";
import { faltamParaBusca } from "@/lib/operon-termos";

type Aba = GrupoFila | "duplicidades" | "proximo";
const GRUPOS: GrupoFila[] = ["abertos", "julgamento", "encerrados", "pendencias"];
const COLUNAS = "id, edital_id, campo, valor, trecho_origem, url_origem, documento_id, pagina, confianca, status, revisado_por, revisado_em, created_at";
const CAMPOS_LOTE = [...CAMPOS_LIDOS, "valor_total"];
const INVALIDAR = ["oe-editais", "oe-contadores", "oe-extracoes", "oe-extracoes-lote", "oe-eventos", "oe-rodadas", "oe-portal-painel", "oe-portal-ficha"];
interface Resultado { acao: "publicar" | "arquivar"; ok: string[]; falhas: { titulo: string; erro: string }[]; marcacoesFalhas: number }

const Texto = ({ children }: { children: string }) => children.length <= 420
  ? <p className="whitespace-pre-line break-words text-sm text-foreground">{children}</p>
  : <details className="text-sm text-foreground"><summary className="cursor-pointer break-words">{children.slice(0, 320).trimEnd()}… <span className="text-primary underline">ver texto completo</span></summary><p className="mt-2 whitespace-pre-line break-words">{children}</p></details>;
const Identidade = ({ e }: { e: EditalRow }) => (
  <div className="flex flex-wrap items-center gap-1.5">
    <FonteBadge slug={e.oe_fonte?.slug} nome={e.oe_fonte?.nome} />
    {semNumero(e.numero) ? <Badge variant="outline">Sem número</Badge> : <span className="text-xs text-muted-foreground">Nº {e.numero}</span>}
  </div>
);

const CuradoriaLote = ({ editais, bloqueado, onAbrir }: { editais: EditalRow[]; bloqueado: boolean; onAbrir: (id: string) => void }) => {
  const { user } = useAuth();
  const { toast } = useToast();
  const qc = useQueryClient();
  const simulando = useModoVisualizacao();
  const [aba, setAba] = useState<Aba>("abertos");
  const [marcados, setMarcados] = useState<string[]>([]);
  const [decisoes, setDecisoes] = useState<DecisoesPares>({});
  const [revisando, setRevisando] = useState(false);
  const [manter, setManter] = useState<Record<string, CampoRevisao[]>>({});
  const [aceites, setAceites] = useState<string[]>([]);
  const [confirmar, setConfirmar] = useState<"publicar" | "arquivar" | null>(null);
  const [resultado, setResultado] = useState<Resultado | null>(null);

  const naFila = useMemo(() => editais.filter(e => NA_FILA.includes(e.status_curadoria)), [editais]);
  const ids = useMemo(() => naFila.map(e => e.id).sort(), [naFila]);
  const extQ = useQuery({
    queryKey: ["oe-extracoes-lote", ids.join(",")], enabled: ids.length > 0,
    queryFn: async () => {
      const todas: LinhaFicha[] = [];
      // Blocos de editais e páginas de 1000 linhas: o limite padrão nunca corta a leitura.
      for (let i = 0; i < ids.length; i += 40) {
        for (let de = 0; ; de += 1000) {
          const { data, error } = await oe.from("oe_extracao").select(COLUNAS).in("edital_id", ids.slice(i, i + 40)).in("campo", CAMPOS_LOTE)
            .order("created_at", { ascending: false }).order("id", { ascending: true }).range(de, de + 999);
          if (error) throw error;
          todas.push(...(data as LinhaFicha[]));
          if ((data as LinhaFicha[]).length < 1000) break;
        }
      }
      return todas;
    },
  });
  const linhasPorEdital = useMemo(() => {
    const m: Record<string, LinhaFicha[]> = {};
    for (const l of extQ.data ?? []) (m[l.edital_id] ??= []).push(l);
    return m;
  }, [extQ.data]);
  const fila = useMemo(() => filaDoLote(editais, linhasPorEdital, decisoes), [editais, linhasPorEdital, decisoes]);
  const idsPares = useMemo(() => [...new Set(fila.pares.flatMap(p => [p.fapes.id, p.confap.id]))].sort(), [fila.pares]);
  const docsQ = useQuery({
    queryKey: ["oe-docs-lote", idsPares.join(",")], enabled: idsPares.length > 0,
    queryFn: async () => {
      const { data, error } = await oe.from("oe_documento").select("id, edital_id").in("edital_id", idsPares).limit(1000);
      if (error) throw error;
      const n: Record<string, number> = {};
      for (const d of data as { edital_id: string }[]) n[d.edital_id] = (n[d.edital_id] ?? 0) + 1;
      return n;
    },
  });

  const grupo = aba === "duplicidades" || aba === "proximo" ? [] : fila.grupos[aba];
  const publica = aba === "abertos" || aba === "julgamento";
  const elegiveis = grupo.filter(a => publica ? podePublicarEmLote(a) : podeArquivarEmLote(a));
  const pendentes = naFila.filter(e => !acompanhamentoConfirmado(e));
  const acompanhados = naFila.filter(acompanhamentoConfirmado);
  const selecionados = grupo.filter(a => marcados.includes(a.edital.id) && (publica ? podePublicarEmLote(a) : podeArquivarEmLote(a)));
  const alternar = (id: string, v: boolean) => setMarcados(m => v ? [...new Set([...m, id])] : m.filter(x => x !== id));
  const todos = elegiveis.length > 0 && selecionados.length === elegiveis.length;
  const ressalvas = (a: AnaliseLote) => ressalvasDoLote(a, manter[a.edital.id] ?? []);
  const faltaAceite = selecionados.filter(a => ressalvas(a).length > 0 && !aceites.includes(a.edital.id)).length;
  const previa = previaIsolada();
  const travado = bloqueado || simulando || previa;

  const mut = useMutation({
    mutationFn: async (acao: "publicar" | "arquivar"): Promise<Resultado> => {
      const r: Resultado = { acao, ok: [], falhas: [], marcacoesFalhas: 0 };
      for (const a of selecionados) {
        const agora = new Date().toISOString(), m = manter[a.edital.id] ?? [];
        try {
          const upd = acao === "publicar" ? payloadPublicacao(a, agora, user?.id, m) : payloadArquivamento(a, agora);
          // Só registros ainda na fila: um edital já publicado nunca é reaberto nem alterado pelo lote.
          const { data, error } = await oe.from("oe_edital").update(upd).eq("id", a.edital.id).in("status_curadoria", NA_FILA).select("id");
          if (error) throw error;
          if (!data?.length) throw new Error("O edital não está mais na fila de curadoria.");
          if (acao === "publicar") for (const x of marcacoesDoLote(a, m)) {
            const { error: e2 } = await oe.from("oe_extracao").update({ status: x.status, revisado_por: user?.id, revisado_em: agora }).eq("id", x.id).eq("status", "pendente");
            if (e2) r.marcacoesFalhas++;
          }
          r.ok.push(a.edital.titulo);
        } catch (e) { r.falhas.push({ titulo: a.edital.titulo, erro: (e as Error).message }); }
      }
      return r;
    },
    onSuccess: (r) => {
      setResultado(r); setRevisando(false); setMarcados([]); setAceites([]); setManter({});
      toast({
        title: r.acao === "publicar" ? `${r.ok.length} ${r.ok.length === 1 ? "edital publicado" : "editais publicados"}` : `${r.ok.length} ${r.ok.length === 1 ? "edital arquivado" : "editais arquivados"}`,
        description: r.falhas.length ? `${r.falhas.length} não ${r.falhas.length === 1 ? "foi concluído" : "foram concluídos"}. Veja o resumo do lote.` : undefined,
        variant: r.falhas.length ? "destructive" : undefined,
      });
    },
    onSettled: () => INVALIDAR.forEach(k => qc.invalidateQueries({ queryKey: [k] })),
  });

  const linha = (a: AnaliseLote) => {
    const e = a.edital, v = rodadaVigente(e.oe_rodada), pode = publica ? podePublicarEmLote(a) : podeArquivarEmLote(a);
    return (
      <li key={e.id} data-testid={`lote-item-${e.id}`} className="flex gap-3 rounded-xl border border-border bg-card p-3">
        <Checkbox className="mt-1 h-5 w-5" checked={marcados.includes(e.id)} disabled={!pode || mut.isPending} onCheckedChange={(c) => alternar(e.id, c === true)} aria-label={`Selecionar ${e.titulo}`} />
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <Identidade e={e} />
            {acompanhamentoConfirmado(e) && <Badge variant="outline">Segunda fase · acompanhamento confirmado</Badge>}
            <Badge variant="secondary">{acompanhamentoConfirmado(e) ? "Acompanhamento de resultados" : SITUACOES[a.situacao ?? ""] ?? "Situação a definir"}</Badge>
            {e.situacao && e.situacao !== a.situacao && <Badge variant="outline">Fonte: {SITUACOES[e.situacao] ?? e.situacao}</Badge>}
            {a.vinculos.some(x => x.papel === "principal") && <Badge variant="outline"><Link2 className="mr-1 h-3 w-3" aria-hidden="true" />Oportunidade única FAPES × CONFAP</Badge>}
            {ressalvasDoLote(a).length > 0 && a.grupo !== "pendencias" && <Badge variant="outline" className="border-warning/40 bg-warning-light text-foreground">Com ressalva</Badge>}
          </div>
          <p className="break-words text-sm font-medium text-foreground">{e.titulo}</p>
          {acompanhamentoConfirmado(e) && <p className="text-sm text-muted-foreground">Fora do trabalho pendente, inclusive após recarregar. Sem publicação ou arquivamento; cronogramas, fontes e coletores preservados.</p>}
          {publica && NA_FILA.includes(e.status_curadoria) && faltamParaBusca(e).length > 0 && <p className="text-sm text-muted-foreground">Para publicar, preencha na ficha: {faltamParaBusca(e).join(", ")}.</p>}
          {a.grupo === "pendencias" ? (
            <ul className="space-y-1">
              {a.criticas.map((c, i) => <li key={i} className="flex gap-2 text-sm text-foreground"><Badge variant="destructive" className="h-fit shrink-0">{ROTULO_TEMA[c.tema]}</Badge><span className="min-w-0 break-words">{c.texto}</span></li>)}
            </ul>
          ) : (
            <p className="text-xs text-muted-foreground">
              {acompanhamentoConfirmado(e) ? `Proposta completa (segunda fase): ${v?.prazo_fim ? fmtData(v.prazo_fim) : "sem data registrada"}` : a.situacao === "em_julgamento" ? "Acompanhamento de resultado" : v?.prazo_fim ? `Prazo: ${fmtData(v.prazo_fim)}` : "Prazo ainda não divulgado"}
              {" · "}{Object.keys(a.campos).length + Object.keys(a.substituicoes).length} {Object.keys(a.campos).length + Object.keys(a.substituicoes).length === 1 ? "sugestão válida do Hermes" : "sugestões válidas do Hermes"}
            </p>
          )}
          <Button variant="link" size="sm" className="h-auto p-0" disabled={mut.isPending} onClick={() => onAbrir(e.id)}>Abrir ficha individual</Button>
        </div>
      </li>
    );
  };

  const lado = (e: EditalRow, principal: boolean | null) => {
    const v = rodadaVigente(e.oe_rodada), a = fila.analises.find(x => x.edital.id === e.id);
    const doCampo = (c: "quem_pode" | "requisitos_ies") => a?.substituicoes[c] || (e[c] ?? "").trim() || a?.campos[c] || "";
    const requisitos: [string, string][] = ([["Público elegível", doCampo("quem_pode")], ["Requisitos da instituição", doCampo("requisitos_ies")]] as [string, string][]).filter(x => x[1]);
    return (
      <div className="min-w-0 space-y-1.5 rounded-lg border border-border p-3">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{PAPEL_FONTE[e.oe_fonte?.slug ?? ""] ?? "Fonte"}</p>
        <div className="flex flex-wrap items-center gap-1.5"><Identidade e={e} /><StatusCuradoriaBadge status={e.status_curadoria} /><Badge variant="secondary">{SITUACOES[e.situacao ?? ""] ?? "Situação a definir"}</Badge></div>
        <p className="break-words text-sm font-medium text-foreground">{e.titulo}</p>
        <p className="text-xs text-muted-foreground">Prazo: {v?.prazo_fim ? fmtData(v.prazo_fim) : "sem rodada registrada"} · {docsQ.isLoading ? "…" : docsQ.data?.[e.id] ?? 0} documentos preservados</p>
        {principal !== null && <Badge variant={principal ? "default" : "outline"}>{principal ? (e.status_curadoria === "publicado" ? "Ficha já publicada no portal" : "Ficha principal da oportunidade") : "Fonte complementar: sem publicação separada, sem descarte"}</Badge>}
        {requisitos.length > 0
          ? <details className="text-sm text-foreground"><summary className="min-h-11 cursor-pointer py-2 text-primary underline">Requisitos específicos desta fonte</summary><div className="space-y-2">{requisitos.map(([r, t]) => <div key={r}><p className="text-xs font-medium text-muted-foreground">{r}</p><Texto>{t}</Texto></div>)}</div></details>
          : <p className="text-xs text-muted-foreground">Sem requisitos específicos registrados nesta fonte.</p>}
        <div className="flex flex-wrap gap-x-4 gap-y-1">
          {NA_FILA.includes(e.status_curadoria) && <Button variant="link" size="sm" className="h-auto p-0" onClick={() => onAbrir(e.id)}>Abrir ficha individual</Button>}
          {e.url_oficial && <a href={e.url_oficial} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-sm font-medium text-primary underline-offset-4 hover:underline">Página oficial<ExternalLink className="h-3 w-3" aria-hidden="true" /></a>}
        </div>
      </div>
    );
  };

  return (
    <Card data-testid="curadoria-lote">
      <CardHeader className="space-y-1">
        <CardTitle className="text-lg font-heading">Curadoria em bloco</CardTitle>
        <CardDescription>
          <span data-testid="fila-pendente">{pendentes.length} oportunidades restantes na fila de curadoria.</span> Nada é publicado ou arquivado sem a sua confirmação.
          {acompanhados.length > 0 && <span className="mt-1 block">{acompanhados.length} CONFAP em acompanhamento confirmado, fora do trabalho pendente, inclusive após recarregar.</span>}
          {!extQ.isLoading && !extQ.isError && <span data-testid="lote-resumo" className="mt-1 block">
            Novas oportunidades: {fila.grupos.abertos.length} prontas e {fila.grupos.pendencias.length} com pendência. Acompanhamento de resultados: {fila.grupos.julgamento.length}, fora da fila de novas oportunidades. Fontes complementares de oportunidades únicas: {fila.grupos.complementares.length}, sem publicação separada.
          </span>}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {extQ.isLoading ? <div className="space-y-2"><Skeleton className="h-10 w-full" /><Skeleton className="h-20 w-full" /></div>
          : extQ.isError ? <div className="space-y-2"><p className="text-sm text-destructive">Não foi possível carregar as propostas do Hermes: {(extQ.error as Error).message}</p><Button variant="outline" size="sm" onClick={() => extQ.refetch()}>Tentar novamente</Button></div>
          : <>
            {resultado && (
              <div role="status" className="space-y-1 rounded-lg border border-border bg-muted p-3 text-sm text-foreground">
                <p className="font-medium">Resumo do último lote: {resultado.ok.length} {resultado.acao === "publicar" ? "publicados" : "arquivados"}{resultado.falhas.length ? `, ${resultado.falhas.length} não concluídos` : ""}.</p>
                {resultado.falhas.map((f, i) => <p key={i} className="break-words text-destructive">{f.titulo}: {f.erro}</p>)}
                {resultado.marcacoesFalhas > 0 && <p className="text-destructive">{resultado.marcacoesFalhas} propostas do Hermes não foram marcadas como revisadas. Confira na ficha individual.</p>}
                <Button variant="ghost" size="sm" onClick={() => setResultado(null)}>Fechar resumo</Button>
              </div>
            )}
            <Tabs value={aba} onValueChange={(v) => setAba(v as Aba)}>
              <TabsList aria-label="Grupos da curadoria em bloco" className="h-auto flex flex-wrap justify-start gap-1">
                {GRUPOS.map(g => <TabsTrigger key={g} value={g} className="min-h-11">{ROTULO_GRUPO[g]} <span className="ml-2 tabular-nums">{fila.grupos[g].length}</span></TabsTrigger>)}
                <TabsTrigger value="duplicidades" className="min-h-11">Oportunidades únicas <span className="ml-2 tabular-nums">{fila.pares.length}</span></TabsTrigger>
                <TabsTrigger value="proximo" className="min-h-11">Próximo lote (prévia) <span className="ml-2 tabular-nums">{DOSSIE.length}</span></TabsTrigger>
              </TabsList>
            </Tabs>
            {simulando && <p className="text-sm text-muted-foreground">Em "Ver como", a fila é somente leitura.</p>}
            {previa && <p data-testid="aviso-previa" className="text-sm text-muted-foreground">{MSG_PREVIA_ISOLADA} Os botões de publicar e arquivar ficam desativados.</p>}
            {bloqueado && !simulando && <p className="text-sm text-muted-foreground">Salve ou descarte as alterações da ficha aberta antes de usar o lote.</p>}

            {aba === "proximo" ? <ProximoLotePrevia editais={editais} linhasPorEdital={linhasPorEdital} onAbrir={onAbrir} /> : aba === "duplicidades" ? (
              fila.pares.length === 0 ? <p className="text-sm text-muted-foreground">Nenhuma oportunidade com registro nas duas fontes (FAPES e CONFAP) na fila.</p> : (
                <div className="space-y-3">
                  <p className="text-sm text-muted-foreground">Cada par abaixo é tratado como uma única oportunidade: uma ficha é publicada e a outra fonte fica vinculada como complementar, sem publicação separada. Nenhuma fonte é descartada e os documentos e requisitos de cada uma continuam nos seus registros. Os ajustes valem para esta sessão de trabalho e não são gravados.</p>
                  {fila.pares.map(p => {
                    const d = decisoes[p.chave] ?? "", principal = principalDoPar(p, decisoes), jaPublicado = p.fapes.status_curadoria === "publicado" || p.confap.status_curadoria === "publicado";
                    const opcoes: [string, string, boolean][] = [
                      [p.fapes.id, "Ficha principal: FAPES (diretriz do ES)", p.confap.status_curadoria === "publicado"],
                      [p.confap.id, "Ficha principal: CONFAP (chamada transnacional)", p.fapes.status_curadoria === "publicado"],
                      ["distintos", "São oportunidades distintas", false],
                    ];
                    return (
                      <div key={p.chave} data-testid={`par-${p.chave}`} className="space-y-3 rounded-xl border border-border p-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge variant={principal ? "default" : "outline"}>{principal ? "Oportunidade única" : "Oportunidades distintas"}</Badge>
                          <Badge variant="outline">{d ? "Ajustado nesta sessão" : jaPublicado ? "Uma das fichas já está publicada" : "Padrão: ficha principal da FAPES"}</Badge>
                          {d && <Button variant="ghost" size="sm" onClick={() => setDecisoes(x => { const n = { ...x }; delete n[p.chave]; return n; })}>Voltar ao padrão</Button>}
                        </div>
                        <div className="grid gap-3 md:grid-cols-2">{lado(p.fapes, principal ? principal.id === p.fapes.id : null)}{lado(p.confap, principal ? principal.id === p.confap.id : null)}</div>
                        <RadioGroup value={principal ? principal.id : "distintos"} onValueChange={(v) => setDecisoes(x => ({ ...x, [p.chave]: v }))} aria-label="Ficha principal da oportunidade" className="gap-2">
                          {opcoes.map(([valor, rotulo, off]) => (
                            <div key={valor} className="flex min-h-11 items-center gap-2">
                              <RadioGroupItem value={valor} id={`${p.chave}-${valor}`} disabled={off} />
                              <Label htmlFor={`${p.chave}-${valor}`} className={off ? "text-muted-foreground" : ""}>{rotulo}{off ? " (a outra ficha já está publicada)" : ""}</Label>
                            </div>
                          ))}
                        </RadioGroup>
                      </div>
                    );
                  })}
                </div>
              )
            ) : grupo.length === 0 ? (
              <p className="text-sm text-muted-foreground">{aba === "encerrados" ? "Nenhum edital comprovadamente encerrado na fila. Os que a fonte marca como encerrados, mas têm rodada com prazo futuro, estão em Pendências críticas." : "Nenhum edital neste grupo."}</p>
            ) : (
              <div className="space-y-3">
                {aba === "pendencias" && <p className="text-sm text-muted-foreground">Estes editais não entram em lote de publicação. Resolva na ficha individual ou, se a oportunidade não deve ser divulgada, arquive os selecionados.</p>}
                {aba === "julgamento" && <p className="text-sm text-muted-foreground">Inscrições encerradas: estes editais ficam fora da fila de novas oportunidades. Se publicados, aparecem no portal como em julgamento, apenas para acompanhamento do resultado.</p>}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex min-h-11 items-center gap-2">
                    <Checkbox id={`todos-${aba}`} className="h-5 w-5" checked={todos} disabled={mut.isPending || !elegiveis.length} onCheckedChange={(c) => setMarcados(m => c === true ? [...new Set([...m, ...elegiveis.map(a => a.edital.id)])] : m.filter(id => !grupo.some(a => a.edital.id === id)))} />
                    <Label htmlFor={`todos-${aba}`}>Selecionar todos ({elegiveis.length})</Label>
                  </div>
                  {publica
                    ? <Button disabled={!selecionados.length || travado || mut.isPending} onClick={() => setRevisando(true)}><Send className="mr-2 h-4 w-4" />Revisar lote ({selecionados.length})</Button>
                    : <Button variant="outline" disabled={!selecionados.length || travado || mut.isPending} onClick={() => setConfirmar("arquivar")}><Archive className="mr-2 h-4 w-4" />Arquivar selecionados ({selecionados.length})</Button>}
                </div>
                <ul className="max-h-[70vh] space-y-2 overflow-y-auto pr-1">{grupo.map(linha)}</ul>
              </div>
            )}
          </>}
      </CardContent>

      <Dialog open={revisando} onOpenChange={(o) => { if (!mut.isPending) setRevisando(o); }}>
        <DialogContent className="flex max-h-[92vh] w-[calc(100vw-1rem)] max-w-3xl flex-col gap-3 p-4 sm:p-6">
          <DialogHeader>
            <DialogTitle>Síntese do lote: {selecionados.length} {selecionados.length === 1 ? "edital" : "editais"}</DialogTitle>
            <DialogDescription>Confira como cada ficha será publicada. O que já está na ficha é preservado; sugestões do Hermes entram só em campos vazios ou no lugar de texto cortado do coletor. Nada foi gravado até aqui.</DialogDescription>
          </DialogHeader>
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto pr-1">
            {selecionados.map(a => {
              const e = a.edital, m = manter[e.id] ?? [], rs = ressalvas(a);
              return (
                <section key={e.id} data-testid={`sintese-${e.id}`} className="space-y-3 rounded-xl border border-border p-3">
                  <div className="space-y-1.5">
                    <Identidade e={e} />
                    <h3 className="break-words text-sm font-semibold text-foreground">{e.titulo}</h3>
                    <div className="flex flex-wrap gap-x-4 gap-y-1">
                      <Button variant="link" size="sm" className="h-auto p-0" onClick={() => alternar(e.id, false)}>Retirar do lote</Button>
                      <Button variant="link" size="sm" className="h-auto p-0" onClick={() => { setRevisando(false); onAbrir(e.id); }}>Ajustar na ficha individual</Button>
                    </div>
                  </div>
                  <dl className="space-y-3">
                    {a.sintese.map(s => {
                      const campo = s.chave as CampoRevisao, mantem = s.substitui !== undefined && m.includes(campo);
                      return (
                        <div key={s.chave} className="space-y-1">
                          <dt className="flex flex-wrap items-center gap-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                            {s.rotulo}
                            <Badge variant={s.origem === "sugestao" && !mantem ? "default" : "outline"} className="normal-case tracking-normal">{mantem ? "Texto cortado mantido" : ROTULO_ORIGEM[s.origem]}</Badge>
                          </dt>
                          <dd className="space-y-1.5">
                            <Texto>{mantem ? s.substitui! : s.texto}</Texto>
                            {s.substitui !== undefined && (
                              <div className="flex min-h-11 items-center gap-2 rounded-lg bg-muted p-2">
                                <Checkbox id={`manter-${e.id}-${s.chave}`} checked={mantem} onCheckedChange={(c) => setManter(x => ({ ...x, [e.id]: c === true ? [...m, campo] : m.filter(k => k !== campo) }))} />
                                <Label htmlFor={`manter-${e.id}-${s.chave}`} className="text-sm font-normal">O texto da ficha veio cortado do coletor e será trocado pela proposta completa. Marque para manter o texto cortado.</Label>
                              </div>
                            )}
                          </dd>
                        </div>
                      );
                    })}
                  </dl>
                  {a.vinculos.filter(x => x.papel === "principal").map(x => {
                    const o = x.outro, vo = rodadaVigente(o.oe_rodada);
                    return (
                      <div key={x.chave} data-testid={`fontes-${e.id}`} className="space-y-1 rounded-lg border border-border bg-muted p-3 text-sm text-foreground">
                        <p className="font-medium">Oportunidade única com duas fontes</p>
                        <p className="break-words"><span className="font-medium">{PAPEL_FONTE[e.oe_fonte?.slug ?? ""] ?? "Esta fonte"} ({e.oe_fonte?.nome}):</span> esta ficha, que será a publicada.</p>
                        <p className="break-words"><span className="font-medium">{PAPEL_FONTE[o.oe_fonte?.slug ?? ""] ?? "Outra fonte"} ({o.oe_fonte?.nome}{semNumero(o.numero) ? "" : ` nº ${o.numero}`}):</span> {o.titulo}. Prazo registrado: {vo?.prazo_fim ? fmtData(vo.prazo_fim) : "sem rodada"}. {docsQ.data?.[o.id] ?? 0} documentos preservados. Continua vinculada como fonte complementar, sem publicação separada e sem descarte.</p>
                        {o.url_oficial && <a href={o.url_oficial} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-medium text-primary underline-offset-4 hover:underline">Página oficial da outra fonte<ExternalLink className="h-3 w-3" aria-hidden="true" /></a>}
                      </div>
                    );
                  })}
                  {a.notas.map((n, i) => <p key={i} className="text-xs text-muted-foreground">{n}</p>)}
                  {rs.length > 0 && (
                    <div className="space-y-2 rounded-lg border border-warning/40 bg-warning-light p-3">
                      {rs.map((r, i) => <p key={i} className="flex gap-2 text-sm text-foreground"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden="true" /><span className="min-w-0 break-words">{r}</span></p>)}
                      <div className="flex min-h-11 items-center gap-2">
                        <Checkbox id={`aceite-${e.id}`} checked={aceites.includes(e.id)} onCheckedChange={(c) => setAceites(x => c === true ? [...x, e.id] : x.filter(k => k !== e.id))} />
                        <Label htmlFor={`aceite-${e.id}`} className="text-sm">Confirmo a publicação deste edital com {rs.length === 1 ? "esta ressalva" : "estas ressalvas"}</Label>
                      </div>
                    </div>
                  )}
                </section>
              );
            })}
            {selecionados.length === 0 && <p className="text-sm text-muted-foreground">Nenhum edital no lote.</p>}
          </div>
          <DialogFooter className="flex-col gap-2 sm:flex-col sm:space-x-0">
            <p className="text-xs text-muted-foreground">O lote não confirma valores, não grava datas de rodada nem classificações por papel. {faltaAceite > 0 && `Faltam ${faltaAceite} ${faltaAceite === 1 ? "confirmação de ressalva" : "confirmações de ressalva"}.`}</p>
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="outline" disabled={mut.isPending} onClick={() => setRevisando(false)}>Voltar sem publicar</Button>
              <Button disabled={!selecionados.length || faltaAceite > 0 || travado || mut.isPending} onClick={() => setConfirmar("publicar")}>
                {mut.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Publicar {selecionados.length} {selecionados.length === 1 ? "edital" : "editais"}
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={confirmar !== null} onOpenChange={(o) => { if (!o) setConfirmar(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{confirmar === "publicar" ? `Publicar ${selecionados.length} ${selecionados.length === 1 ? "edital" : "editais"} no portal?` : `Arquivar ${selecionados.length} ${selecionados.length === 1 ? "edital" : "editais"}?`}</AlertDialogTitle>
            <AlertDialogDescription>
              {confirmar === "publicar" ? (aba === "julgamento" ? "Os editais abaixo passam a aparecer no portal como em julgamento, para acompanhamento do resultado, e não como oportunidades abertas." : "Os editais abaixo passam a aparecer no portal dos usuários.") : "Os editais abaixo saem da fila de curadoria. Nenhum registro ou documento é excluído e o arquivamento pode ser desfeito."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <ul className="max-h-48 list-disc space-y-1 overflow-y-auto pl-5 text-sm text-foreground">{selecionados.map(a => <li key={a.edital.id} className="break-words">{a.edital.oe_fonte?.nome}: {a.edital.titulo}</li>)}</ul>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={() => { const acao = confirmar; setConfirmar(null); if (acao) mut.mutate(acao); }}>{confirmar === "publicar" ? "Publicar agora" : "Arquivar agora"}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
};

export default CuradoriaLote;
