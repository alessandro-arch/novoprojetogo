import { useCallback, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Placeholder } from "@/components/servicedesk/sd-ui";
import { useIsMobile } from "@/hooks/use-mobile";
import { ArrowLeft, Check, FileText } from "lucide-react";
import OperonUserMenu from "@/components/operon/OperonUserMenu";
import AdminReturnLink from "@/components/admin/AdminReturnLink";
import IndicadoresUsuarios from "@/components/operon/IndicadoresUsuarios";
import EditalCuradoriaDetail from "@/components/operon/EditalCuradoriaDetail";
import CuradoriaLote from "@/components/operon/CuradoriaLote";
import HomologacaoLote from "@/components/operon/HomologacaoLote";
import FonteBadge from "@/components/operon/FonteBadge";
import AbrangenciaBadge, { ABRANGENCIAS, correspondeAbrangencia } from "@/components/operon/AbrangenciaBadge";
import type { Tables } from "@/integrations/supabase/types";
import { useAuth } from "@/contexts/AuthContext";
import { carregarFontesCuradoria, correspondeFonte, type IdentidadeFonte } from "@/lib/operon-fontes";
import { acompanhamentoConfirmado } from "@/lib/operon-curadoria-state";

// Tabelas oe_* ainda não estão nos tipos gerados: cast pontual.
export const oe = supabase as any;

export interface Rodada extends Partial<Pick<Tables<"oe_rodada">, "resultado_em">> { id?: string; ordem: number; abertura: string | null; prazo_fim: string | null; texto_original?: string | null; observacao?: string | null }
export interface EditalRow extends Partial<Pick<Tables<"oe_edital">, "resumo_tldr" | "resumo_tldr_atualizado_em" | "publicado_em">> {
  id: string; fonte_id: string; numero: string | null; ano: number | null; titulo: string; categoria: string | null;
  situacao: string | null; status_curadoria: string; url_oficial: string | null; visto_ultima_vez_em: string | null;
  objetivo: string | null; recursos: string | null; quem_pode: string | null; contrapartida: string | null; areas: string[] | null;
  palavras_chave?: string[] | null; termos_proximos?: string[] | null;
  requisitos_ies: string | null; restricao_ies: string | null;
  abrangencia?: string | null;
  valor_total_reais?: number | string | null; valor_tipo?: string | null; valor_observacao?: string | null;
  valor_confirmado_em?: string | null; valor_confirmado_por?: string | null;
  verificado_em?: string | null; verificado_por?: string | null;
  oe_fonte?: IdentidadeFonte | null; oe_rodada?: Rodada[];
}

export const fmtData = (v: string | null | undefined, hora = false) => {
  if (!v) return "-";
  const d = new Date(v);
  if (isNaN(d.getTime())) return "-";
  const meiaNoiteUtc = d.getUTCHours() === 0 && d.getUTCMinutes() === 0 && d.getUTCSeconds() === 0 && d.getUTCMilliseconds() === 0;
  return d.toLocaleString("pt-BR", { timeZone: meiaNoiteUtc ? "UTC" : "America/Sao_Paulo", day: "2-digit", month: "2-digit", year: "numeric", ...(hora ? { hour: "2-digit", minute: "2-digit" } : {}) });
};

const t = (v: string | null) => (v ? new Date(v).getTime() : null);

/** Em andamento hoje; senão a próxima futura; senão a última. */
export const rodadaVigente = (rodadas: Rodada[] = [], agora = Date.now()): Rodada | null => {
  if (!rodadas.length) return null;
  const ord = [...rodadas].sort((a, b) => a.ordem - b.ordem);
  const andamento = ord.find((r) => (t(r.abertura) ?? -Infinity) <= agora && (t(r.prazo_fim) ?? Infinity) >= agora);
  if (andamento) return andamento;
  const futura = ord.filter((r) => (t(r.abertura) ?? t(r.prazo_fim) ?? 0) > agora)
    .sort((a, b) => (t(a.abertura) ?? t(a.prazo_fim) ?? 0) - (t(b.abertura) ?? t(b.prazo_fim) ?? 0))[0];
  return futura ?? ord[ord.length - 1];
};

/** Situação calculada pelas rodadas; sem datas de rodada, usa a situação gravada. Revogação gravada prevalece. */
export const situacaoEdital = (e: Pick<EditalRow, "situacao" | "oe_rodada">, agora = Date.now()): string | null => {
  if (e.situacao === "revogado") return e.situacao;
  const rodadas = (e.oe_rodada ?? []).filter((r) => t(r.abertura) != null || t(r.prazo_fim) != null || t(r.resultado_em ?? null) != null);
  if (!rodadas.length) return e.situacao;
  if (rodadas.some((r) => (t(r.prazo_fim) ?? -Infinity) >= agora || (t(r.abertura) ?? -Infinity) > agora)) return "aberto";
  if (rodadas.some((r) => t(r.prazo_fim) != null && (t(r.resultado_em ?? null) ?? Infinity) > agora)) return "em_julgamento";
  const resultados = rodadas.map((r) => t(r.resultado_em ?? null));
  if (resultados.some((x) => x != null) && resultados.every((x) => x == null || x <= agora)) return "encerrado";
  return e.situacao;
};

/** Vigente = situação derivada aberta (rodada em andamento ou futura). */
export const ehVigente = (e: EditalRow, agora = Date.now()): boolean =>
  !acompanhamentoConfirmado(e) && e.status_curadoria !== "descartado" && situacaoEdital(e, agora) === "aberto";

export interface FiltrosCuradoria { vigencia: string; fonte: string; esfera?: string; abrangencia: string; situacao: string; ano: string }
export const FILTROS_PADRAO: FiltrosCuradoria = { vigencia: "__none__", fonte: "__none__", esfera: "__none__", abrangencia: "__none__", situacao: "__none__", ano: "__none__" };
export const filtrarCuradoria = (rows: EditalRow[], f: FiltrosCuradoria, agora = Date.now()) => rows.filter((e) => {
  if (acompanhamentoConfirmado(e) ? f.vigencia !== "acompanhamento" : f.vigencia === "acompanhamento") return false;
  const sit = situacaoEdital(e, agora);
  return correspondeFonte(e, f)
    && (f.ano === "__none__" || e.ano === Number(f.ano))
    && correspondeAbrangencia(e.abrangencia, f.abrangencia)
    && (f.situacao === "__none__" || sit === f.situacao)
    && (f.vigencia === "vigentes" ? ehVigente(e, agora) : f.vigencia === "em_julgamento" ? sit === "em_julgamento" : true);
});
/** Quantos editais da aba atual ficam escondidos pelos filtros. */
export const editaisOcultos = (rows: EditalRow[], f: FiltrosCuradoria, status: string, agora = Date.now()) => {
  const daAba = rows.filter((e) => (f.vigencia === "acompanhamento" ? acompanhamentoConfirmado(e) : !acompanhamentoConfirmado(e)) && (status === "__none__" || e.status_curadoria === status));
  return daAba.length - filtrarCuradoria(daAba, f, agora).length;
};

export const exigeConfirmacaoSemRodadas = (situacao: string | null, rodadas: Rodada[]): boolean =>
  situacao === "aberto" && rodadas.length === 0;

/** Dias corridos até o prazo, no horário de Brasília (0 = fecha hoje). */
export const diasAte = (prazo: string | null | undefined, agora = new Date()): number | null => {
  if (!prazo) return null;
  const d = new Date(prazo);
  if (isNaN(d.getTime())) return null;
  const fmt = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" });
  return Math.round((new Date(fmt.format(d)).getTime() - new Date(fmt.format(agora)).getTime()) / 86400000);
};

export const SITUACOES: Record<string, string> = { aberto: "Aberto", em_julgamento: "Em julgamento", encerrado: "Encerrado", resultado: "Resultado", revogado: "Revogado" };
export const STATUS: Record<string, string> = { rascunho: "Rascunho", em_revisao: "Em revisão", publicado: "Publicado", descartado: "Descartado" };
const NONE = "__none__";
export const StatusCuradoriaBadge = ({ status }: { status: string }) => (
  <Badge variant="outline" className={status === "publicado" ? "border-success/30 bg-success-light text-success" : status === "em_revisao" ? "border-warning/30 bg-warning-light text-warning-foreground" : "border-border bg-muted text-muted-foreground"}>
    {status === "publicado" && <Check className="mr-1 h-3 w-3" />}{STATUS[status] ?? status}
  </Badge>
);
export const semNumero = (n: string | null) => !n || n.trim().toLowerCase().replace(/\s/g, "") === "s/n";

const CuradoriaPage = () => {
  const { user } = useAuth();
  const isMobile = useIsMobile();
  const [fonte, setFonte] = useState(NONE);
  const [esfera, setEsfera] = useState(NONE);
  const [abrangencia, setAbrangencia] = useState(NONE);
  const [situacao, setSituacao] = useState(NONE);
  const [vigencia, setVigencia] = useState(NONE);
  const [status, setStatus] = useState(NONE);
  const [ano, setAno] = useState(NONE);
  const [selId, setSelId] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [trocaPendente, setTrocaPendente] = useState<(() => void) | null>(null);
  const navigate = useNavigate();
  const mudar = (acao: () => void) => {
    if (saving) return;
    if (dirty) setTrocaPendente(() => acao);
    else acao();
  };
  const acompanharAlteracoes = useCallback((valor: boolean) => setDirty(valor), []);
  const acompanharGravacao = useCallback((valor: boolean) => setSaving(valor), []);
  const manterVisivel = useCallback((novoStatus: string) => {
    setStatus((atual) => atual !== NONE && atual !== novoStatus ? NONE : atual);
  }, []);

  const fontesQ = useQuery({
    queryKey: ["oe-fontes", "curadoria", user?.id],
    queryFn: carregarFontesCuradoria,
    enabled: !!user,
  });

  const listaQ = useQuery({
    queryKey: ["oe-editais"],
    queryFn: async () => {
      const { data, error } = await oe.from("oe_edital").select("id, fonte_id, numero, ano, titulo, categoria, situacao, status_curadoria, url_oficial, visto_ultima_vez_em, verificado_em, verificado_por, publicado_em, resumo_tldr, resumo_tldr_atualizado_em, objetivo, recursos, quem_pode, requisitos_ies, restricao_ies, abrangencia, contrapartida, areas, palavras_chave, termos_proximos, valor_total_reais, valor_tipo, valor_observacao, valor_confirmado_em, valor_confirmado_por, oe_fonte(slug, nome, esfera, uf), oe_rodada(id, ordem, abertura, prazo_fim, resultado_em)").limit(1000);
      if (error) throw error;
      return data as EditalRow[];
    },
  });

  const filtros = useMemo<FiltrosCuradoria>(() => ({ vigencia, fonte, esfera, abrangencia, situacao, ano }), [vigencia, fonte, esfera, abrangencia, situacao, ano]);
  const limparFiltros = () => mudar(() => { setVigencia(NONE); setFonte(NONE); setEsfera(NONE); setAbrangencia(NONE); setSituacao(NONE); setAno(NONE); setSelId(null); });
  const listaBase = useMemo(() => {
    const agora = Date.now();
    const rows = filtrarCuradoria(listaQ.data ?? [], filtros, agora)
      .map((e) => ({ e, v: rodadaVigente(e.oe_rodada) }));
    const prazo = (x: { v: Rodada | null }) => t(x.v?.prazo_fim ?? null);
    const futuros = rows.filter((x) => { const p = prazo(x); return p != null && p >= agora; }).sort((a, b) => (prazo(a) ?? 0) - (prazo(b) ?? 0));
    const vencidos = rows.filter((x) => { const p = prazo(x); return p != null && p < agora; }).sort((a, b) => (prazo(b) ?? 0) - (prazo(a) ?? 0));
    const semDatas = rows.filter((x) => prazo(x) == null)
      .sort((a, b) => (t(b.e.visto_ultima_vez_em) ?? 0) - (t(a.e.visto_ultima_vez_em) ?? 0));
    return [...futuros, ...vencidos, ...semDatas];
  }, [listaQ.data, filtros]);
  const ocultos = useMemo(() => editaisOcultos(listaQ.data ?? [], filtros, status), [listaQ.data, filtros, status]);

  const lista = useMemo(() => listaBase.filter(({ e }) => status === NONE || e.status_curadoria === status), [listaBase, status]);
  const contagens = Object.fromEntries(Object.keys(STATUS).map((s) => [s, listaBase.filter(({ e }) => e.status_curadoria === s).length]));
  const vigentesHoje = useMemo(() => lista.filter((x) => ehVigente(x.e)).length, [lista]);

  const selecionado = listaQ.data?.find((e) => e.id === selId) ?? null;
  const anoAtual = new Date().getFullYear();
  const anos = Array.from(new Set([anoAtual + 1, anoAtual, 2026, anoAtual - 1, anoAtual - 2])).sort((a, b) => b - a);

  const filtro = (label: string, value: string, set: (v: string) => void, opts: [string, string][], todos = "Todos") => (
    <div className="space-y-1 min-w-[140px] flex-1">
      <Label className="text-xs">{label}</Label>
      <Select value={value} disabled={saving} onValueChange={(v) => mudar(() => { set(v); setSelId(null); })}>
        <SelectTrigger><SelectValue /></SelectTrigger>
        <SelectContent>
          <SelectItem value={NONE}>{todos}</SelectItem>
          {opts.map(([v, l]) => <SelectItem key={v} value={v}>{label === "Fonte" ? <FonteBadge slug={fontesQ.data?.find(f => f.id === v)?.slug} nome={l} /> : l}</SelectItem>)}
        </SelectContent>
      </Select>
    </div>
  );

  const listaView = (
    <div className="space-y-2">
      {!listaQ.isLoading && !listaQ.isError && (
        <p className="text-sm text-muted-foreground">{vigencia === "em_julgamento" ? `${lista.length} editais em julgamento` : `${vigentesHoje} editais vigentes`}</p>
      )}
      {listaQ.isLoading ? (
        Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-24 w-full rounded-xl" />)
      ) : listaQ.isError ? (
        <div className="space-y-2">
          <Placeholder title="Não foi possível carregar os editais" text={(listaQ.error as Error)?.message ?? "Erro desconhecido"} />
          <Button variant="outline" size="sm" onClick={() => listaQ.refetch()}>Tentar novamente</Button>
        </div>
      ) : lista.length === 0 ? (
        <Placeholder title="Nenhum edital com esses filtros" text="Ajuste fonte, situação, status ou ano." />
      ) : (
        lista.map(({ e, v }) => (
          <Button
            variant="ghost"
            key={e.id}
            disabled={saving}
            onClick={() => { if (selId !== e.id) mudar(() => setSelId(e.id)); }}
            className={`h-auto block whitespace-normal w-full text-left bg-card rounded-xl border p-4 transition-shadow hover:shadow-card ${selId === e.id ? "border-primary" : "border-border"}`}
          >
            <div className="flex flex-wrap items-center gap-1.5 mb-1">
              <StatusCuradoriaBadge status={e.status_curadoria} />
              <FonteBadge slug={e.oe_fonte?.slug} nome={e.oe_fonte?.nome} />
              <AbrangenciaBadge abrangencia={e.abrangencia} curadoria />
              {semNumero(e.numero) ? <Badge variant="outline">Sem número</Badge> : <span className="text-xs text-muted-foreground">Nº {e.numero}</span>}
              {situacaoEdital(e) && <Badge variant="secondary">{SITUACOES[situacaoEdital(e) ?? ""] ?? situacaoEdital(e)}</Badge>}
              {!v && situacaoEdital(e) === "aberto" && <Badge variant="destructive">Prazo a confirmar</Badge>}
              {(() => {
                const dias = diasAte(v?.prazo_fim);
                if (dias == null || dias < 0) return null;
                return <Badge variant={dias <= 7 ? "default" : "outline"}>{dias === 0 ? "Fecha hoje" : `Faltam ${dias} dias`}</Badge>;
              })()}
            </div>
            {e.status_curadoria === "publicado" && e.verificado_em && <p className="text-xs text-success mb-1">Publicado em {fmtData(e.verificado_em, true)}</p>}
            <p className="font-medium text-foreground text-sm line-clamp-2">{e.titulo}</p>
            <p className="text-xs text-muted-foreground mt-1">
              {e.categoria ?? "Sem categoria"} · {!v && situacaoEdital(e) === "em_julgamento" ? "Inscrições encerradas, acompanhe o resultado" : `Prazo: ${v ? fmtData(v.prazo_fim) : situacaoEdital(e) === "aberto" ? "A confirmar" : "Datas ainda não extraídas"}`}
            </p>
          </Button>
        ))
      )}
    </div>
  );

  const abrirFicha = (id: string) => mudar(() => { setSelId(id); requestAnimationFrame(() => document.getElementById("ficha-curadoria")?.scrollIntoView({ block: "start" })); });

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b border-border bg-card">
        <div className="container mx-auto px-4 py-4 flex flex-wrap gap-3 items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg gradient-primary flex items-center justify-center">
              <FileText className="w-5 h-5 text-primary-foreground" />
            </div>
            <div>
              <h1 className="text-lg font-bold font-heading text-foreground">Operon Editais</h1>
              <p className="text-xs text-muted-foreground">Curadoria</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-1">
            <AdminReturnLink onNavigate={mudar} />
            <Button variant="ghost" size="sm" onClick={() => mudar(() => navigate("/editais/curadoria/previa-v22"))}>Prévia v2.2</Button>
            <Button asChild variant="ghost" size="sm"><Link to="/editais"><ArrowLeft className="w-4 h-4 mr-1" /> Voltar</Link></Button>
            <OperonUserMenu onNavigate={mudar} />
          </div>
        </div>
      </header>

      <main className="container mx-auto px-4 py-6 space-y-6">
        <div>
          <h2 className="text-2xl font-bold font-heading text-foreground">Curadoria de editais</h2>
          <p className="text-sm text-muted-foreground">Resumos feitos pela curadoria. Confirme no texto oficial do edital.</p>
        </div>

        <IndicadoresUsuarios />

        {!listaQ.isLoading && !listaQ.isError && (
          <>
            <HomologacaoLote editais={listaQ.data ?? []} bloqueado={dirty || saving} onAbrir={abrirFicha} />
            <details>
              <summary className="min-h-11 cursor-pointer py-2 text-sm font-medium text-primary underline-offset-4 hover:underline">Arquivar encerrados, duplicidades e análise por grupo</summary>
              <div className="mt-2"><CuradoriaLote editais={listaQ.data ?? []} bloqueado={dirty || saving} onAbrir={abrirFicha} /></div>
            </details>
          </>
        )}

        <Tabs value={status} onValueChange={(valor) => mudar(() => { setStatus(valor); setSelId(null); })}>
          <TabsList aria-label="Status da curadoria" className="h-auto flex flex-wrap justify-start gap-1">
            {[["rascunho", "Rascunhos"], ["em_revisao", "Em revisão"], ["publicado", "Publicados"], ["descartado", "Descartados"], [NONE, "Todos"]].map(([valor, label]) => (
              <TabsTrigger key={valor} value={valor} disabled={saving}>
                {label} <span className="ml-2 tabular-nums">{listaQ.isLoading ? "…" : listaQ.isError ? "-" : valor === NONE ? listaBase.length : contagens[valor] ?? 0}</span>
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
        {!listaQ.isLoading && !listaQ.isError && ocultos > 0 && (
          <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            <span>{ocultos === 1 ? "1 edital oculto pelos filtros" : `${ocultos} editais ocultos pelos filtros`}</span>
            <Button variant="outline" size="sm" disabled={saving} onClick={limparFiltros}>Limpar filtros</Button>
          </div>
        )}

        <div className="flex flex-wrap gap-3">
          {filtro("Vigência", vigencia, setVigencia, [["vigentes", "Vigentes"], ["em_julgamento", "Em julgamento"], ["acompanhamento", "Acompanhamento CONFAP confirmado"]])}
          {filtro("Fonte", fonte, setFonte, (fontesQ.data ?? []).map((f) => [f.id, f.nome]))}
          {filtro("Esfera", esfera, setEsfera, [["estadual", "Estadual"], ["nacional", "Nacional"]], "Todas")}
          {filtro("Abrangência", abrangencia, setAbrangencia, [...ABRANGENCIAS.map(([v, l]): [string, string] => [v, l]), ["a_definir", "A definir"]], "Todas")}
          {filtro("Situação", situacao, setSituacao, Object.entries(SITUACOES))}
          {filtro("Ano", ano, setAno, anos.map((a) => [String(a), String(a)]))}
        </div>
        {fontesQ.isError && <p className="text-xs text-destructive">Não foi possível carregar as fontes.</p>}

        {isMobile ? (
          selecionado ? (
            <div id="ficha-curadoria" className="space-y-3 scroll-mt-4">
              <Button variant="ghost" size="sm" disabled={saving} onClick={() => mudar(() => setSelId(null))}><ArrowLeft className="w-4 h-4 mr-1" /> Voltar à lista</Button>
              <EditalCuradoriaDetail key={selecionado.id} edital={selecionado} onDirtyChange={acompanharAlteracoes} onPendingChange={acompanharGravacao} onStatusChange={manterVisivel} />
            </div>
          ) : listaView
        ) : (
          <div id="ficha-curadoria" className="grid grid-cols-[minmax(280px,380px)_1fr] gap-6 items-start scroll-mt-4">
            <div className="max-h-[calc(100vh-120px)] overflow-y-auto pr-1 sticky top-4">{listaView}</div>
            {selecionado ? <EditalCuradoriaDetail key={selecionado.id} edital={selecionado} onDirtyChange={acompanharAlteracoes} onPendingChange={acompanharGravacao} onStatusChange={manterVisivel} />
              : <Placeholder title="Selecione um edital para revisar" text="Escolha um item na lista ao lado." />}
          </div>
        )}
      </main>
      <AlertDialog open={Boolean(trocaPendente)} onOpenChange={(aberto) => { if (!aberto) setTrocaPendente(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle>Alterações não salvas</AlertDialogTitle><AlertDialogDescription>Deseja descartar as alterações não salvas e trocar de edital ou filtro?</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Continuar editando</AlertDialogCancel>
            <AlertDialogAction onClick={() => { trocaPendente?.(); setDirty(false); setTrocaPendente(null); }}>Descartar alterações e continuar</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default CuradoriaPage;
