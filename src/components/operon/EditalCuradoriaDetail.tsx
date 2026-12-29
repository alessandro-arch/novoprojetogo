import { curadorSimulado } from "@/lib/view-as";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Placeholder } from "@/components/servicedesk/sd-ui";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/hooks/use-toast";
import { AlertTriangle, Check, ExternalLink, Download, Loader2 } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { oe, fmtData, rodadaVigente, SITUACOES, situacaoEdital, semNumero, exigeConfirmacaoSemRodadas, type EditalRow, type Rodada } from "@/pages/editais/CuradoriaPage";
import { supabase } from "@/integrations/supabase/client";
import { acompanhamentoConfirmado, atualizarEditalNaLista, transicaoCuradoria, validarAcaoAcompanhamento, type AcaoCuradoria } from "@/lib/operon-curadoria-state";
import FonteBadge from "@/components/operon/FonteBadge";
import AbrangenciaBadge, { ABRANGENCIAS } from "@/components/operon/AbrangenciaBadge";
import { Switch } from "@/components/ui/switch";
import { Sparkles } from "lucide-react";
import { gerarSugestoes, type CampoIA, type SugestoesIA } from "@/lib/operon-ia";
import OperonIASugestao from "@/components/operon/OperonIASugestao";
import OperonIARodadas from "@/components/operon/OperonIARodadas";
import ValorCuradoria from "@/components/operon/ValorCuradoria";
import AdaptiveCuradoriaPanel from "@/components/operon/AdaptiveCuradoriaPanel";
import { confirmacaoAoPublicar, type EntradaValor } from "@/lib/operon-valores";
import { cortado, extracoesDaCuradoria, ROTULO_STATUS, superadaNoJson, textoLegivel, type EditalFicha, type LinhaFicha, type RodadaFicha } from "@/lib/operon-ficha-propostas";
import { CAMPOS_LIDOS, CAMPOS_REVISAO, revisaoDaCuradoria, type CampoRevisao } from "@/lib/operon-curadoria-revisao";
import { urlSegura } from "@/lib/operon-propostas-elegibilidade";

type Campo = "objetivo" | "recursos" | "quem_pode" | "requisitos_ies" | "contrapartida" | "areas";
const CAMPOS: { key: Campo; label: string }[] = [
  { key: "objetivo", label: "Objetivo" },
  { key: "recursos", label: "Recursos" },
  { key: "quem_pode", label: "Quem pode participar" },
  { key: "requisitos_ies", label: "Da Instituição de Ensino Superior" },
  { key: "contrapartida", label: "Contrapartida" },
  { key: "areas", label: "Áreas (separadas por vírgula)" },
];
const CONF: Record<string, { label: string; variant: "default" | "secondary" | "outline" }> = {
  alta: { label: "Confiança alta", variant: "default" },
  media: { label: "Confiança média", variant: "secondary" },
  baixa: { label: "Confiança baixa", variant: "outline" },
};
const DESTAQUE = ["retificacao", "retificação", "errata", "adendo"];
const EVENTOS: Record<string, string> = {
  novo_edital: "Novo edital", prazo_alterado: "Prazo alterado", retificacao: "Retificação", errata: "Errata",
  adendo: "Adendo", anexo_novo: "Novo anexo", versao_atualizada: "Versão atualizada", rodada_aberta: "Rodada aberta",
  status_mudou: "Situação alterada", resultado_preliminar: "Resultado preliminar", resultado_final: "Resultado final",
  resultado_retificado: "Resultado retificado", resultado_sem_efeito: "Resultado sem efeito", edital_revogado: "Edital revogado",
  prazo_de_recurso: "Prazo de recurso",
};

type Extracao = LinhaFicha;
const NONE = "__none__";
const SELECAO: CampoRevisao[] = ["restricao_ies", "abrangencia"];
const HERMES = Object.fromEntries(CAMPOS_REVISAO.map(c => [c.campo, c.hermes])) as Record<CampoRevisao, string>;
const ROTULO = Object.fromEntries(CAMPOS_REVISAO.map(c => [c.campo, c.rotulo])) as Record<CampoRevisao, string>;
type OrigemObjetivo = { fingerprint: string; linhaId: string; proposta: string };
type EstagioObjetivo = OrigemObjetivo & { revisto: string | null; tocado: boolean; dispensado: boolean };
function origemObjetivo(item: ReturnType<typeof revisaoDaCuradoria>["itens"]["objetivo"], docs: any[]): OrigemObjetivo | null {
  const l = item.linha;
  const doc = l && docs.find(d => d.id === l.documento_id);
  const outros = docs.filter(d => d.id !== doc?.id && !d.substituido && DESTAQUE.includes(String(d.tipo ?? "").toLowerCase()));
  if (!l || !doc || doc.substituido || !urlSegura(doc.url) || urlSegura(l.url_origem) !== urlSegura(doc.url) ||
      l.status !== "pendente" || l.confianca !== "alta" || !Number.isInteger(l.pagina) || (l.pagina ?? 0) <= 0 ||
      !item.evidencia.trim() || cortado(item.evidencia) || /^[[{]/.test(item.evidencia) ||
      typeof l.valor !== "string" || /^[[{]/.test(l.valor.trim()) || !item.valorProposto || cortado(item.valorProposto) ||
      outros.some(d => !Number.isFinite(Date.parse(doc.publicado_em ?? "")) || !Number.isFinite(Date.parse(d.publicado_em ?? "")) || Date.parse(d.publicado_em) >= Date.parse(doc.publicado_em))) return null;
  const documento = (d: any) => [d.id, d.url, d.tipo, d.versao ?? null, d.hash_sha256 ?? null, d.publicado_em ?? null, d.substituido ?? null];
  return {
    fingerprint: JSON.stringify([
      [l.id, l.documento_id, l.url_origem, l.valor, l.trecho_origem, l.pagina, l.confianca, l.status, l.created_at, l.origem ?? null],
      documento(doc), outros.map(documento).sort((a,b)=>String(a[0]).localeCompare(String(b[0]))),
    ]),
    linhaId: l.id, proposta: item.valorProposto,
  };
}
type Tela = "pendente" | "revisada" | "editado" | "ficha" | "vazio";
const ROTULO_TELA: Record<Tela, string> = {
  pendente: "Sugestão do Hermes, não revisada", revisada: "Sugestão revisada, ainda não salva", editado: "Alterado nesta revisão",
  ficha: "Conteúdo já na ficha", vazio: "Em branco",
};
const Alerta = ({ children }: { children: React.ReactNode }) => (
  <p className="flex gap-2 rounded-lg border border-warning/40 bg-warning-light p-2 text-sm text-foreground"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden="true" /><span className="min-w-0 break-words">{children}</span></p>
);
/** Seção opcional: abre sozinha quando há pendência crítica. */
function Recolhivel({ titulo, selo, critico, abertoInicial = false, children }: { titulo: string; selo: string; critico: boolean; abertoInicial?: boolean; children: React.ReactNode }) {
  const [aberto, setAberto] = useState(critico || abertoInicial);
  useEffect(() => { if (critico) setAberto(true); }, [critico]);
  return (
    <details open={aberto} onToggle={(e) => setAberto(e.currentTarget.open)} className="rounded-xl border border-border">
      <summary className="flex min-h-11 cursor-pointer flex-wrap items-center justify-between gap-2 p-3 text-sm font-medium text-foreground">
        {titulo}<Badge variant={critico ? "destructive" : "outline"}>{critico ? "Exige revisão" : selo}</Badge>
      </summary>
      <div className="space-y-3 p-3 pt-0">{children}</div>
    </details>
  );
}

const useLista = <T,>(key: string, id: string, table: string, order: string, asc: boolean, extra?: (q: any) => any) =>
  useQuery({
    queryKey: [key, id],
    queryFn: async () => {
      let q = oe.from(table).select("*").eq("edital_id", id);
      if (extra) q = extra(q);
      const { data, error } = await q.order(order, { ascending: asc });
      if (error) throw error;
      return data as T[];
    },
  });

const Bloco = ({ q, vazio, children }: { q: { isLoading: boolean; isError: boolean; error: unknown; refetch: () => void; data?: unknown[] }; vazio: string; children: React.ReactNode }) => {
  if (q.isLoading) return <div className="space-y-2"><Skeleton className="h-12 w-full" /><Skeleton className="h-12 w-full" /></div>;
  if (q.isError) return <div className="space-y-2"><Placeholder title="Não foi possível carregar" text={(q.error as Error)?.message ?? ""} /><Button variant="outline" size="sm" onClick={() => q.refetch()}>Tentar novamente</Button></div>;
  if (!q.data?.length) return <Placeholder title={vazio} text="" />;
  return <>{children}</>;
};

const toText = (e: EditalRow, k: Campo) => (k === "areas" ? (e.areas ?? []).join(", ") : (e[k] ?? ""));

const EditalCuradoriaDetail = ({ edital, onDirtyChange, onPendingChange, onStatusChange }: {
  edital: EditalRow; onDirtyChange?: (dirty: boolean) => void; onPendingChange?: (pending: boolean) => void; onStatusChange?: (status: string) => void;
}) => {
  const { user } = useAuth();
  const { toast } = useToast();
  const qc = useQueryClient();
  const [form, setForm] = useState<Record<Campo, string>>(() =>
    Object.fromEntries(CAMPOS.map((c) => [c.key, toText(edital, c.key)])) as Record<Campo, string>);
  const [restricaoIes, setRestricaoIes] = useState(edital.restricao_ies ?? "__none__");
  const [abrangencia, setAbrangencia] = useState(edital.abrangencia ?? "__none__");
  const [resumo, setResumo] = useState(edital.resumo_tldr ?? "");
  const [resumoSalvo, setResumoSalvo] = useState((edital.resumo_tldr ?? "").trim());
  const [confirmarPublicacao, setConfirmarPublicacao] = useState(false);
  const [estado, setEstado] = useState(edital);
  const [sobrescrever, setSobrescrever] = useState(false);
  const [iaSobrescrever, setIaSobrescrever] = useState(false);
  const [sugestoes, setSugestoes] = useState<SugestoesIA>({});
  const [anterioresIA, setAnterioresIA] = useState<Partial<Record<CampoIA, string>>>({});
  const [salvandoRodadas, setSalvandoRodadas] = useState(false);
  const acompanharRodadas = useCallback((pending: boolean) => setSalvandoRodadas(pending), []);
  const curadorQ = useQuery({
    queryKey: ["oe-ia-curador", user?.id], enabled: Boolean(user), retry: false,
    queryFn: async () => { const sim = curadorSimulado(); if (sim !== null) return sim; const { data, error } = await supabase.rpc("oe_is_curador"); if (error) throw error; return data === true; },
  });
  // Sugestões do Hermes carregadas em tela: enquanto não revisadas, não contam como alteração e não entram em nenhum salvamento.
  const [sugeridos, setSugeridos] = useState<Partial<Record<CampoRevisao, string>>>({});
  const [marcados, setMarcados] = useState<CampoRevisao[]>([]);
  const [revisados, setRevisados] = useState<CampoRevisao[]>([]);
  const rodadasQ = useLista<Rodada>("oe-rodadas", edital.id, "oe_rodada", "ordem", true);
  const docsQ = useLista<any>("oe-docs", edital.id, "oe_documento", "publicado_em", false);
  const evQ = useLista<any>("oe-eventos", edital.id, "oe_evento", "ocorrido_em", false);
  const extQ = useLista<Extracao>("oe-extracoes", edital.id, "oe_extracao", "created_at", false,
    (q) => q.in("campo", CAMPOS_LIDOS));
  const revisao = useMemo(
    () => revisaoDaCuradoria(estado as unknown as EditalFicha, (rodadasQ.data ?? []) as unknown as RodadaFicha[], extQ.data ?? []),
    [estado, rodadasQ.data, extQ.data]);
  const [estagioObjetivo, setEstagioObjetivo] = useState<EstagioObjetivo | null>(null);
  const objetivoTocado = useRef(false);
  const consultasObjetivoProntas = extQ.isSuccess && docsQ.isSuccess && !extQ.isFetching && !docsQ.isFetching;
  const fonteObjetivo = consultasObjetivoProntas ? origemObjetivo(revisao.itens.objetivo, docsQ.data ?? []) : null;
  const origemAtualNoCache = () => {
    const ek = ["oe-extracoes", edital.id], dk = ["oe-docs", edital.id];
    const es = qc.getQueryState(ek), ds = qc.getQueryState(dk);
    if (es?.status !== "success" || ds?.status !== "success" || es.fetchStatus !== "idle" || ds.fetchStatus !== "idle") return null;
    const exts = qc.getQueryData<Extracao[]>(ek), docs = qc.getQueryData<any[]>(dk);
    if (!exts || !docs) return null;
    const r = revisaoDaCuradoria(estado as unknown as EditalFicha, (rodadasQ.data ?? []) as unknown as RodadaFicha[], exts);
    return origemObjetivo(r.itens.objetivo, docs);
  };
  const estagioFonteAtual = Boolean(estagioObjetivo && fonteObjetivo?.fingerprint === estagioObjetivo.fingerprint && !estado.verificado_em && !estado.verificado_por);
  const ler = (c: CampoRevisao) => c === "resumo_tldr" ? resumo : c === "restricao_ies" ? restricaoIes : c === "abrangencia" ? abrangencia : form[c];
  const original = (c: CampoRevisao) => SELECAO.includes(c) ? (estado[c] ?? NONE) : (estado[c] ?? "");
  const semValor = (v: string) => !v.trim() || v === NONE;
  const objetivoValidoParaRevisar = (v: string) => !semValor(v) && !cortado(v) && !/^[[{]/.test(v.trim());
  const stageRevisado = Boolean(estagioObjetivo && estagioFonteAtual && !estagioObjetivo.dispensado &&
    estagioObjetivo.revisto === form.objetivo && objetivoValidoParaRevisar(form.objetivo));
  const objetivoGuardadoPodeSalvar = () => Boolean(estagioObjetivo && !estado.verificado_em && !estado.verificado_por && !estagioObjetivo.dispensado &&
    estagioObjetivo.revisto === form.objetivo && objetivoValidoParaRevisar(form.objetivo) &&
    origemAtualNoCache()?.fingerprint === estagioObjetivo.fingerprint);
  const pendente = (c: CampoRevisao) => c === "objetivo" && estagioObjetivo ? !stageRevisado
    : sugeridos[c] !== undefined && !revisados.includes(c) && ler(c) === sugeridos[c];
  const efetivo = (c: CampoRevisao) => pendente(c) ? original(c) : ler(c);
  const assinatura = JSON.stringify([CAMPOS_REVISAO.map(c => efetivo(c.campo)), form.areas]);
  const [salvo, setSalvo] = useState(assinatura);
  const sugestoesPendentes = Object.keys(sugestoes).length > 0;
  const [valorDirty, setValorDirty] = useState(false);
  const [entradaValor, setEntradaValor] = useState<EntradaValor | null>(null);
  const dirty = assinatura !== salvo || sugestoesPendentes || Boolean(estagioObjetivo?.tocado && estagioObjetivo.revisto !== form.objetivo && form.objetivo !== original("objetivo"));
  const editarObjetivo = (value: string) => {
    objetivoTocado.current = true;
    setEstagioObjetivo(atual => atual ? { ...atual, revisto: null, tocado: true, dispensado: false } : atual);
    setMarcados(atual => atual.includes("objetivo") ? atual : [...atual, "objetivo"]);
    setForm(atual => ({ ...atual, objetivo: value }));
  };
  const escreverCampoIA = (key: CampoIA, value: string) => {
    if (key === "resumo_tldr") setResumo(value);
    else if (key === "restricao_ies") setRestricaoIes(value || "__none__");
    else if (key === "abrangencia") setAbrangencia(value || "__none__");
    else if (key === "objetivo") editarObjetivo(value);
    else if (key !== "rodadas") setForm(current => ({ ...current, [key]: value }));
  };
  const concluirSugestao = (key: CampoIA, descartar = false) => {
    if (descartar && key !== "rodadas") escreverCampoIA(key, anterioresIA[key] ?? "");
    setSugestoes(current => { const next = { ...current }; delete next[key]; return next; });
  };
  const iaMut = useMutation({
    mutationFn: () => gerarSugestoes(edital.id, sobrescrever),
    onSuccess: result => {
      const anteriores: Partial<Record<CampoIA, string>> = {};
      for (const [key, suggestion] of Object.entries(result.propostas)) {
        const campo = key as CampoIA;
        if (typeof suggestion.valor !== "string" || campo === "rodadas" || campo === "valor_total_reais" || campo === "valor_tipo") continue;
        // A IA só complementa: sem "sobrescrever", o que já foi carregado ou editado nesta tela é preservado.
        const c = campo as CampoRevisao;
        if (!sobrescrever && !semValor(ler(c)) && ler(c) !== original(c)) { delete result.propostas[campo]; continue; }
        anteriores[campo] = campo === "resumo_tldr" ? resumo : campo === "restricao_ies" ? restricaoIes : campo === "abrangencia" ? abrangencia : form[campo];
        escreverCampoIA(campo, suggestion.valor);
      }
      setAnterioresIA(anteriores);
      setIaSobrescrever(sobrescrever);
      setSugestoes(result.propostas);
      toast({ title: Object.keys(result.propostas).length ? "Sugestões prontas para revisão" : "Nenhuma sugestão elegível", description: "Nada foi salvo ou publicado." });
    },
    onError: (error: Error) => toast({ title: "Não foi possível gerar com IA", description: error.message, variant: "destructive" }),
  });
  useEffect(() => { setEstado(edital); }, [edital]);
  useEffect(() => { onDirtyChange?.(dirty || valorDirty); }, [dirty, valorDirty, onDirtyChange]);
  useEffect(() => () => { onDirtyChange?.(false); onPendingChange?.(false); }, [onDirtyChange, onPendingChange]);
  useEffect(() => {
    if (!dirty && !valorDirty) return;
    const avisar = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ""; };
    window.addEventListener("beforeunload", avisar);
    return () => window.removeEventListener("beforeunload", avisar);
  }, [dirty, valorDirty]);
  const revisorQ = useQuery({
    queryKey: ["oe-revisor", estado.verificado_por], enabled: Boolean(estado.verificado_por),
    queryFn: async () => {
      const { data, error } = await supabase.from("profiles").select("full_name, email").eq("user_id", estado.verificado_por ?? "").maybeSingle();
      if (error) throw error;
      return data;
    },
  });
  const revisor = revisorQ.data?.full_name || revisorQ.data?.email || (estado.verificado_por === user?.id ? user?.user_metadata?.full_name || user?.email : null);

  // Legacy suggestions for empty fields. Truncated objectives have a separate lifecycle below.
  const carregou = useRef(false);
  useEffect(() => {
    if (carregou.current || !extQ.isSuccess || extQ.isFetching || !extQ.data) return;
    carregou.current = true;
    const novos: Partial<Record<CampoRevisao, string>> = {};
    for (const { campo } of CAMPOS_REVISAO) {
      const it = revisao.itens[campo];
      if (it.situacao === "sugestao" && it.valorProposto && semValor(ler(campo))) {
        novos[campo] = it.valorProposto;
        if (campo === "objetivo") setForm(atual => ({ ...atual, objetivo: it.valorProposto! }));
        else escreverCampoIA(campo, it.valorProposto);
      }
    }
    if (Object.keys(novos).length) { setSugeridos(novos); setMarcados(atual => [...new Set([...atual, ...Object.keys(novos) as CampoRevisao[]])]); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [extQ.data, extQ.isSuccess, extQ.isFetching]);
  // Fresh source identity governs a separate provisional review. Never overwrite a human-edited field.
  useEffect(() => {
    // Fail closed while requests are in flight; identical successful refetch need not revoke a review.
    if (extQ.isFetching || docsQ.isFetching) return;
    if (!estagioObjetivo) {
      const it = revisao.itens.objetivo;
      if (fonteObjetivo && estado.status_curadoria === "rascunho" && !estado.verificado_em && !estado.verificado_por &&
          it.situacao === "alternativa" && cortado(original("objetivo")) && ler("objetivo") === original("objetivo") &&
          !objetivoTocado.current && it.alertas.every(a => a.includes("ficha está cortado") || a.includes("diverge da proposta"))) {
        setEstagioObjetivo({ ...fonteObjetivo, revisto: null, tocado: false, dispensado: false });
        setForm(atual => ({ ...atual, objetivo: fonteObjetivo.proposta }));
        setMarcados(atual => [...new Set<CampoRevisao>([...atual, "objetivo"])]);
      }
      return;
    }
    if (!fonteObjetivo) {
      if (estagioObjetivo.revisto !== null) setEstagioObjetivo(atual => atual ? { ...atual, revisto: null } : atual);
      if (!estagioObjetivo.tocado && ler("objetivo") === estagioObjetivo.proposta && ler("objetivo") !== original("objetivo"))
        setForm(atual => ({ ...atual, objetivo: original("objetivo") }));
      return;
    }
    if (fonteObjetivo.fingerprint !== estagioObjetivo.fingerprint) {
      setEstagioObjetivo(atual => atual ? { ...atual, ...fonteObjetivo, revisto: null } : atual);
      if (!estagioObjetivo.tocado && !estagioObjetivo.dispensado && (ler("objetivo") === estagioObjetivo.proposta || ler("objetivo") === original("objetivo")))
        setForm(atual => ({ ...atual, objetivo: fonteObjetivo.proposta }));
      setMarcados(atual => [...new Set<CampoRevisao>([...atual, "objetivo"])]);
    } else if (!estagioObjetivo.tocado && !estagioObjetivo.dispensado && ler("objetivo") === original("objetivo") && ler("objetivo") !== fonteObjetivo.proposta) {
      setForm(atual => ({ ...atual, objetivo: fonteObjetivo.proposta }));
      setMarcados(atual => [...new Set<CampoRevisao>([...atual, "objetivo"])]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fonteObjetivo?.fingerprint, extQ.isFetching, docsQ.isFetching, extQ.isError, docsQ.isError, estagioObjetivo?.fingerprint, estado.objetivo]);
  const pendentes = CAMPOS_REVISAO.map(c => c.campo).filter(pendente);
  const selecionadas = pendentes.filter(c => marcados.includes(c) && (c !== "objetivo" || !estagioObjetivo ||
    (estagioFonteAtual && !estagioObjetivo.dispensado && objetivoValidoParaRevisar(form.objetivo))));
  const objetivoProvisorio = Boolean(estagioObjetivo && !stageRevisado && estagioFonteAtual && !estagioObjetivo.dispensado);
  const objetivoBloqueiaPublicacao = Boolean(estagioObjetivo && !stageRevisado) ||
    ((estado.status_curadoria !== "publicado" || ler("objetivo") !== original("objetivo")) && !objetivoValidoParaRevisar(efetivo("objetivo")));
  const publicacaoObjetivoInvalida = (acao: AcaoCuradoria) =>
    (acao === "publicar" || (acao === "salvar_publicado" && (!!estagioObjetivo || ler("objetivo") !== original("objetivo")))) &&
    (estagioObjetivo ? !objetivoGuardadoPodeSalvar() : !objetivoValidoParaRevisar(efetivo("objetivo")));
  const revisarSelecionadas = () => {
    if (estagioObjetivo && selecionadas.includes("objetivo")) {
      if (origemAtualNoCache()?.fingerprint !== estagioObjetivo.fingerprint || !objetivoValidoParaRevisar(form.objetivo) || estagioObjetivo.dispensado) {
        toast({ title: "Fonte do objetivo mudou. Confira novamente antes de revisar.", variant: "destructive" });
        return;
      }
      setEstagioObjetivo(atual => atual ? { ...atual, revisto: form.objetivo } : atual);
    }
    setRevisados(atual => [...new Set([...atual, ...selecionadas])]);
    setMarcados([]);
    toast({ title: `${selecionadas.length} ${selecionadas.length === 1 ? "sugestão revisada" : "sugestões revisadas"} nesta tela`, description: "Ainda não foram salvas nem publicadas. Use os botões no fim da ficha para gravar." });
  };
  const dispensar = (c: CampoRevisao) => {
    if (c === "objetivo" && estagioObjetivo) {
      setEstagioObjetivo(atual => atual ? { ...atual, revisto: null, tocado: true, dispensado: true } : atual);
      setForm(atual => ({ ...atual, objetivo: original("objetivo") }));
      setMarcados(atual => atual.filter(x => x !== c));
      return;
    }
    escreverCampoIA(c, SELECAO.includes(c) ? (original(c) === NONE ? "" : original(c)) : original(c));
    setSugeridos(atual => { const n = { ...atual }; delete n[c]; return n; });
    setMarcados(atual => atual.filter(x => x !== c));
  };
  const tela = (c: CampoRevisao): Tela => c === "objetivo" && estagioObjetivo && stageRevisado ? "revisada" : pendente(c) ? "pendente" : sugeridos[c] !== undefined && ler(c) === sugeridos[c] ? "revisada"
    : ler(c) !== original(c) ? "editado" : semValor(ler(c)) ? "vazio" : "ficha";
  const critico = (c: CampoRevisao) => ler(c) === original(c) && revisao.itens[c].critico;
  const papeisCriticos = revisao.papeis.filter(p => p.restritivo || p.bloqueios.length > 0);
  const criticos = [
    ...CAMPOS_REVISAO.filter(c => critico(c.campo)).map(c => `${c.rotulo}: ${revisao.itens[c.campo].alertas[0]}`),
    ...revisao.prazos.filter(p => p.situacao === "diverge" || p.situacao === "nao_registrado").map(p => `${p.rotulo}: ${p.situacao === "diverge" ? `a proposta (${p.exibicao}) diverge da data registrada (${p.registrado}).` : `proposta de ${p.exibicao} ainda não registrada na ficha.`}`),
    ...(papeisCriticos.length ? [`Participantes por papel: ${papeisCriticos.length} ${papeisCriticos.length === 1 ? "classificação exige" : "classificações exigem"} análise.`] : []),
  ];

  // Proposta corrente por campo: superadas e rejeitadas ficam só no histórico, e JSON nunca chega à ficha.
  const extPorCampo = extracoesDaCuradoria(extQ.data ?? []);

  const norm = (s: string | null | undefined) => (s ?? "").trim();
  const payloadCampos = (agora = new Date().toISOString()) => ({
    resumo_tldr: norm(efetivo("resumo_tldr")) || null,
    ...(norm(efetivo("resumo_tldr")) !== resumoSalvo ? { resumo_tldr_atualizado_em: agora } : {}),
    ...(!estagioObjetivo || objetivoGuardadoPodeSalvar() ? { objetivo: norm(efetivo("objetivo")) || null } : {}),
    recursos: norm(efetivo("recursos")) || null,
    quem_pode: norm(efetivo("quem_pode")) || null,
    requisitos_ies: norm(efetivo("requisitos_ies")) || null,
    restricao_ies: efetivo("restricao_ies") === NONE ? null : efetivo("restricao_ies"),
    abrangencia: efetivo("abrangencia") === NONE ? null : efetivo("abrangencia"),
    contrapartida: norm(efetivo("contrapartida")) || null,
    areas: form.areas.split(",").map((s) => s.trim()).filter(Boolean),
  });

  const invalidar = () => {
    ["oe-editais", "oe-contadores", "oe-extracoes", "oe-eventos", "oe-rodadas", "oe-portal-painel", "oe-portal-ficha"].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
  };

  const mut = useMutation({
    onMutate: async (acao: AcaoCuradoria) => {
      if (publicacaoObjetivoInvalida(acao)) throw new Error("Preencha e revise o objetivo antes de publicar.");
      validarAcaoAcompanhamento(edital, acao);
      await qc.cancelQueries({ queryKey: ["oe-editais"] });
      const anteriores = qc.getQueriesData<EditalRow[]>({ queryKey: ["oe-editais"] });
      const anterior = estado;
      const patch = transicaoCuradoria(acao, new Date().toISOString(), user?.id);
      const campos = acao === "descartar" || acao === "despublicar" ? {} : { ...payloadCampos(), ...(acao === "publicar" ? confirmacaoAoPublicar(entradaValor, user?.id, new Date().toISOString()) : {}) };
      const atualizado = { ...estado, ...campos, ...patch };
      qc.setQueriesData<EditalRow[]>({ queryKey: ["oe-editais"] }, (lista) => atualizarEditalNaLista(lista, edital.id, atualizado));
      setEstado(atualizado);
      onStatusChange?.(atualizado.status_curadoria);
      return { anteriores, anterior, assinatura, atualizado };
    },
    mutationFn: async (acao: AcaoCuradoria) => {
      if (publicacaoObjetivoInvalida(acao)) throw new Error("Preencha e revise o objetivo antes de publicar.");
      validarAcaoAcompanhamento(edital, acao);
      const agora = new Date().toISOString();
      const campos = acao === "descartar" || acao === "despublicar" ? {} : { ...payloadCampos(agora), ...(acao === "publicar" ? confirmacaoAoPublicar(entradaValor, user?.id, agora) : {}) };
      const upd = { ...campos, ...transicaoCuradoria(acao, agora, user?.id) };
      const { error } = await oe.from("oe_edital").update(upd).eq("id", edital.id);
      if (error) throw error;
      let falhas = 0;
      if (acao === "publicar" || acao === "salvar_publicado") {
        for (const x of extQ.data ?? []) {
          // Histórico superado e conteúdo ilegível não são revisados como proposta corrente.
          // Só os campos textuais de sempre: propostas estruturadas não têm decisão gravada antes das proteções da fase A.
          if (!CAMPOS.some(c => c.key === x.campo) || superadaNoJson(x) || textoLegivel(x.valor) === null) continue;
          if (x.campo === "objetivo" && estagioObjetivo) {
            if (x.id !== estagioObjetivo.linhaId) continue;
            if (!objetivoGuardadoPodeSalvar()) { falhas++; continue; }
          }
          const final = x.campo === "areas"
            ? form.areas.split(",").map((s) => s.trim()).filter(Boolean).join(",")
            : norm(efetivo(x.campo as CampoRevisao));
          const extraido = x.campo === "areas"
            ? (x.valor ?? "").split(",").map((s) => s.trim()).filter(Boolean).join(",")
            : norm(textoLegivel(x.valor));
          try {
          const { error: e2 } = await oe.from("oe_extracao").update({
            status: final === extraido ? "aprovado" : "editado", revisado_por: user?.id, revisado_em: agora,
          }).eq("id", x.id);
          if (e2) falhas++;
          } catch { falhas++; }
        }
      }
      return { acao, falhas, upd };
    },
    onSuccess: ({ acao, falhas, upd }, _variavel, contexto) => {
      if (contexto) {
        setEstado({ ...contexto.atualizado, ...upd });
        if (acao === "publicar" || acao === "salvar_publicado") setEstagioObjetivo(null);
        if (acao !== "descartar" && acao !== "despublicar") {
          setSalvo(contexto.assinatura);
          setResumoSalvo(upd.resumo_tldr ?? "");
        }
      }
      if ((acao === "publicar" || acao === "salvar_publicado") && falhas > 0) {
        toast({
          title: "Edital publicado com ressalva",
          description: `O edital foi publicado, mas ${falhas} ${falhas === 1 ? "extração não foi marcada" : "extrações não foram marcadas"}. Revise as extrações manualmente.`,
          variant: "destructive",
        });
      } else {
        toast({ title: acao === "publicar" ? "Edital publicado" : acao === "revisao" ? "Salvo como em revisão" : acao === "despublicar" ? "Edital despublicado" : acao === "salvar_publicado" ? "Alterações publicadas salvas" : "Edital descartado" });
      }
    },
    onError: (e: Error, _acao, contexto) => {
      contexto?.anteriores.forEach(([key, data]) => qc.setQueryData(key, data));
      if (contexto) setEstado(contexto.anterior);
      toast({ title: "Erro ao salvar", description: e.message, variant: "destructive" });
    },
    onSettled: invalidar,
  });

  const busy = mut.isPending || iaMut.isPending || salvandoRodadas;
  useEffect(() => { onPendingChange?.(busy); }, [busy, onPendingChange]);
  const publicado = estado.status_curadoria === "publicado";
  const vig = rodadaVigente(rodadasQ.data ?? []);
  const agora = Date.now();

  const idDe = (c: CampoRevisao) => c === "resumo_tldr" ? "resumo-tldr" : c === "restricao_ies" ? "restricao-ies" : c === "abrangencia" ? "abrangencia" : `campo-${c}`;
  const rotuloDe = (c: CampoRevisao) => c === "objetivo" && edital.oe_fonte?.slug === "fapes" ? "Finalidade" : ROTULO[c];
  // Moldura comum: situação do campo, exceções da revisão, alertas, alternativa válida e, recolhidos, evidência e histórico.
  const moldura = (c: CampoRevisao, controle: React.ReactNode) => {
    const it = revisao.itens[c], t = tela(c), intacto = ler(c) === original(c), textual = !SELECAO.includes(c);
    const hist = extPorCampo[HERMES[c]]?.historico ?? [];
    const doc = it.linha ? (docsQ.data ?? []).find((d) => d.id === it.linha?.documento_id) : null;
    const url = urlSegura(doc?.url) ?? urlSegura(it.linha?.url_origem);
    return (
      <div key={c} data-campo={c} data-situacao={t} className={`space-y-2 rounded-xl border p-3 ${t === "pendente" ? "border-primary/40 bg-primary/5" : "border-border"}`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Label htmlFor={idDe(c)}>{rotuloDe(c)}</Label>
          <Badge variant={t === "pendente" ? "default" : t === "ficha" ? "secondary" : "outline"}>{ROTULO_TELA[t]}</Badge>
        </div>
        {controle}
        {c === "objetivo" && objetivoBloqueiaPublicacao && <Alerta>
          <span id="objetivo-validacao">
          {estagioObjetivo && !estagioFonteAtual ? "Fonte do objetivo indisponível ou alterada. A revisão foi invalidada; confira a proposta vigente." : objetivoProvisorio ? <>O objetivo anterior está cortado. O texto proposto pelo Hermes é provisório: confira a evidência e revise antes de publicar. Nada foi gravado.
            <span className="block mt-1">Página {it.linha?.pagina}: {it.evidencia}</span>
            {url && <a href={url} target="_blank" rel="noopener noreferrer" className="underline">Documento oficial</a>}</> :
            "O objetivo ainda não está completo e revisado. Corrija e revise antes de publicar."}
          </span>
        </Alerta>}
        {t === "pendente" && (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <div className="flex min-h-11 items-center gap-2">
              <Checkbox id={`incluir-${c}`} disabled={c === "objetivo" && !!estagioObjetivo && (!estagioFonteAtual || estagioObjetivo.dispensado || !objetivoValidoParaRevisar(form.objetivo))} checked={marcados.includes(c)} onCheckedChange={(v) => setMarcados(atual => v === true ? [...new Set([...atual, c])] : atual.filter(x => x !== c))} />
              <Label htmlFor={`incluir-${c}`} className="font-normal">Incluir na revisão</Label>
            </div>
            <Button type="button" variant="ghost" size="sm" onClick={() => dispensar(c)}>Dispensar sugestão</Button>
          </div>
        )}
        {intacto && it.alertas.map((a) => <Alerta key={a}>{a}</Alerta>)}
        {textual && !intacto && cortado(ler(c)) && <Alerta>O texto termina com reticências: complete antes de publicar.</Alerta>}
        {intacto && it.situacao === "alternativa" && it.valorProposto && (
          <div className="space-y-2 rounded-lg border border-border bg-muted/40 p-3 text-sm">
            <p className="text-xs font-medium text-muted-foreground">Proposta vigente do Hermes</p>
            <p className="whitespace-pre-wrap break-words text-foreground">{it.exibicaoProposta}</p>
            <Button type="button" variant="outline" size="sm" onClick={() => escreverCampoIA(c, it.valorProposto ?? "")}>Usar valor extraído</Button>
          </div>
        )}
        {intacto && it.textoIncompleto && (
          <div className="space-y-2 rounded-lg border border-border bg-muted/40 p-3 text-sm">
            <p className="text-xs font-medium text-muted-foreground">Texto incompleto enviado pelo Hermes, não carregado</p>
            <p className="whitespace-pre-wrap break-words text-muted-foreground">{it.textoIncompleto}</p>
            <Button type="button" variant="outline" size="sm" onClick={() => escreverCampoIA(c, it.textoIncompleto ?? "")}>Copiar para completar manualmente</Button>
          </div>
        )}
        <OperonIASugestao sugestao={sugestoes[c]} aceitar={() => concluirSugestao(c)} descartar={() => concluirSugestao(c, true)} disabled={busy} />
        {extQ.isLoading ? <Skeleton className="h-6 w-40" /> : (it.linha || hist.length > 0) && (
          <details className="text-xs text-muted-foreground">
            <summary className="cursor-pointer py-2 font-medium">Evidência e histórico{hist.length > 0 ? ` (${hist.length})` : ""}</summary>
            <div className="space-y-3">
              {it.linha && (
                <div className="space-y-1">
                  <p className="font-medium">Proposta do Hermes, {(ROTULO_STATUS[it.linha.status] ?? it.linha.status).toLowerCase()}{it.linha.confianca && CONF[it.linha.confianca] ? `, ${CONF[it.linha.confianca].label.toLowerCase()}` : ""}</p>
                  {it.exibicaoProposta && it.exibicaoProposta !== ler(c) && <p className="whitespace-pre-wrap break-words">{it.exibicaoProposta}</p>}
                  {it.evidencia ? <p className="italic border-l-2 border-border pl-2 whitespace-pre-wrap break-words">"{it.evidencia}"</p> : <p>Sem trecho de origem. Confira o documento oficial.</p>}
                  <p>{it.linha.pagina ? `Página ${it.linha.pagina}` : "Página não informada"}{doc?.rotulo ? `, ${doc.rotulo}` : ""}</p>
                  {url && <a href={url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-medium text-primary underline underline-offset-2 break-all">Abrir o documento oficial <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" /></a>}
                </div>
              )}
              {hist.length > 0 && (
                <div>
                  <p className="font-medium">Histórico</p>
                  <ul className="mt-1 space-y-2">
                    {hist.map((h) => (
                      <li key={h.linha.id} className="border-l-2 border-border pl-2 space-y-0.5">
                        <p className="font-medium">{h.motivo} · {fmtData(h.linha.created_at)}</p>
                        <p className="whitespace-pre-wrap break-words">{h.texto || "Conteúdo sem texto legível."}</p>
                      </li>
                    ))}
                  </ul>
                  <p className="mt-2">Registros de histórico servem só para consulta e não podem ser aplicados à ficha.</p>
                </div>
              )}
            </div>
          </details>
        )}
      </div>
    );
  };
  const campoTexto = (c: Exclude<CampoRevisao, "restricao_ies" | "abrangencia">) => moldura(c, c === "resumo_tldr" ? (
    <>
      <Textarea id="resumo-tldr" rows={4} value={resumo} onChange={(event) => setResumo(event.target.value)} aria-describedby="resumo-tldr-dica resumo-tldr-contador" />
      <div className="flex flex-wrap justify-between gap-2 text-xs text-muted-foreground">
        <p id="resumo-tldr-dica">3 a 4 frases, linguagem científica: objeto, público elegível, aporte, prazo, restrição de IES</p>
        <span id="resumo-tldr-contador" className="tabular-nums">{Array.from(resumo).length} caracteres</span>
      </div>
    </>
  ) : <Textarea id={idDe(c)} aria-describedby={c === "objetivo" && objetivoBloqueiaPublicacao ? "objetivo-validacao" : undefined} rows={4} value={form[c]} onChange={(e) => c === "objetivo" ? editarObjetivo(e.target.value) : setForm({ ...form, [c]: e.target.value })} />);
  const linhaPapel = (p: (typeof revisao.papeis)[number]) => (
    <li key={p.id} className="space-y-1 border-l-2 border-border pl-2 text-sm">
      <p className="text-foreground"><span className="font-medium">{p.titulo}</span>: {p.estado}{p.condicao ? `, ${p.condicao}` : ""}</p>
      {p.bloqueios.map((b) => <p key={b} className="text-xs text-warning-foreground">{b}</p>)}
    </li>
  );

  return (
    <div className="space-y-4 min-w-0">
      {publicado && !(mut.isPending && mut.variables === "publicar") && (
        <div role="status" className="sticky top-0 z-10 rounded-xl border border-success/30 bg-success-light p-4 text-foreground flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm min-w-0"><Check className="inline mr-2 h-4 w-4 text-success" />Publicado em {fmtData(estado.verificado_em, true)} por {revisor || "revisor identificado no registro"}. Já visível no portal dos usuários.</p>
          <Button asChild variant="outline" size="sm"><a href={`/editais/${edital.id}`} target="_blank" rel="noopener noreferrer">Ver no portal <ExternalLink className="ml-1 h-4 w-4" /></a></Button>
        </div>
      )}
      <Card className="rounded-xl">
        <CardContent className="py-5 space-y-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <FonteBadge slug={edital.oe_fonte?.slug} nome={edital.oe_fonte?.nome} />
            <AbrangenciaBadge abrangencia={efetivo("abrangencia") === NONE ? null : efetivo("abrangencia")} curadoria />
            {semNumero(edital.numero) ? <Badge variant="outline">Sem número</Badge> : <Badge variant="outline">Nº {edital.numero}</Badge>}
            {edital.categoria && <Badge variant="secondary">{edital.categoria}</Badge>}
            {situacaoEdital(edital) && <Badge variant="secondary">{SITUACOES[situacaoEdital(edital) ?? ""] ?? situacaoEdital(edital)}</Badge>}
          </div>
          <h3 className="text-lg font-bold font-heading text-foreground">{edital.titulo}</h3>
          {edital.url_oficial && (
            <a href={edital.url_oficial} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-sm text-primary hover:underline">
              Abrir no site oficial <ExternalLink className="w-3.5 h-3.5" />
            </a>
          )}
          <p className="text-xs text-muted-foreground">Resumos feitos pela curadoria. Confirme no texto oficial do edital.</p>
        </CardContent>
      </Card>

      <AdaptiveCuradoriaPanel edital={edital} />

      {(Object.keys(sugeridos).length > 0 || criticos.length > 0) && (
        <section aria-label="Propostas do Hermes" className="space-y-3 rounded-xl border border-primary/30 bg-primary/5 p-4">
          {Object.keys(sugeridos).length > 0 && (
            <p role="status" className="text-sm text-foreground">
              {Object.keys(sugeridos).length === 1 ? "1 proposta vigente do Hermes foi carregada em campo vazio" : `${Object.keys(sugeridos).length} propostas vigentes do Hermes foram carregadas nos campos vazios`}: {(Object.keys(sugeridos) as CampoRevisao[]).map(rotuloDe).join(", ")}. Nada foi salvo, aprovado ou publicado.
            </p>
          )}
          {pendentes.length > 0 && (
            <div className="flex flex-wrap items-center gap-3">
              <Button type="button" disabled={busy || selecionadas.length === 0} onClick={revisarSelecionadas}><Check className="mr-2 h-4 w-4" />Revisar sugestões selecionadas ({selecionadas.length})</Button>
              <p className="text-xs text-muted-foreground">Para tratar uma exceção, desmarque, edite ou dispense a sugestão no próprio campo.</p>
            </div>
          )}
          {criticos.length > 0 && (
            <div className="space-y-1">
              <p className="text-sm font-medium text-foreground">Pontos que exigem revisão humana</p>
              <ul className="list-disc space-y-1 pl-5 text-sm text-foreground">{criticos.map((t) => <li key={t} className="break-words">{t}</li>)}</ul>
            </div>
          )}
        </section>
      )}

      <Card className="rounded-xl">
        <CardHeader><CardTitle className="text-base">Dados essenciais</CardTitle></CardHeader>
        <CardContent><fieldset disabled={busy} className="space-y-4">
          {extQ.isError && <p className="text-xs text-destructive">Não foi possível carregar os valores extraídos.</p>}
          {campoTexto("resumo_tldr")}
          {campoTexto("quem_pode")}
          {moldura("restricao_ies", (
            <Select value={restricaoIes} onValueChange={setRestricaoIes}>
              <SelectTrigger id="restricao-ies"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="__none__">Não analisado</SelectItem>
                <SelectItem value="sem_restricao">Sem restrição</SelectItem>
                <SelectItem value="exclui_privadas_com_fins_lucrativos">Exclui IES privadas com fins lucrativos</SelectItem>
                <SelectItem value="somente_publicas">Somente IES públicas</SelectItem>
                <SelectItem value="outra">Outra restrição</SelectItem>
                <SelectItem value="nao_informado">Edital não trata do tema</SelectItem>
              </SelectContent>
            </Select>
          ))}
          {revisao.papeis.length > 0 && (
            <div data-bloco="papeis" className="space-y-2 rounded-xl border border-border p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-medium text-foreground">Participantes por papel</p>
                <Badge variant="outline">Propostas do Hermes, somente consulta</Badge>
              </div>
              {papeisCriticos.length > 0 && <ul className="space-y-2">{papeisCriticos.map(linhaPapel)}</ul>}
              {revisao.papeis.length > papeisCriticos.length && (
                <details className="text-sm">
                  <summary className="cursor-pointer py-2 text-xs font-medium text-muted-foreground">Demais classificações ({revisao.papeis.length - papeisCriticos.length})</summary>
                  <ul className="space-y-2">{revisao.papeis.filter(p => !papeisCriticos.includes(p)).map(linhaPapel)}</ul>
                </details>
              )}
              <p className="text-xs text-muted-foreground">A aprovação individual de cada classificação ainda não está habilitada nesta tela. Nada aqui é gravado.</p>
            </div>
          )}
          {moldura("abrangencia", (
            <Select value={abrangencia} onValueChange={setAbrangencia}>
              <SelectTrigger id="abrangencia"><SelectValue /></SelectTrigger>
              <SelectContent>
                {ABRANGENCIAS.map(([valor, label]) => <SelectItem key={valor} value={valor}>{label}</SelectItem>)}
                <SelectItem value="__none__">A definir</SelectItem>
              </SelectContent>
            </Select>
          ))}
          {campoTexto("recursos")}
        </fieldset></CardContent>
      </Card>

      <Card className="rounded-xl">
        <CardHeader><CardTitle className="text-base">Prazo e datas das rodadas</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          {revisao.prazos.length > 0 && (
            <ul data-bloco="prazos" className="space-y-2">
              {revisao.prazos.map((p) => (
                <li key={p.id} className={`space-y-1 rounded-xl border p-3 text-sm ${p.situacao === "diverge" || p.situacao === "nao_registrado" ? "border-warning/40 bg-warning-light" : "border-border"}`}>
                  <p className="text-foreground"><span className="font-medium">{p.rotulo}, proposta do Hermes:</span> {p.exibicao}</p>
                  <p className="text-xs text-muted-foreground">{
                    p.situacao === "confere" ? `Confere com a data já registrada na ficha (${p.registrado}).`
                    : p.situacao === "diverge" ? `Diverge da data registrada na ficha (${p.registrado}). Confira o documento antes de decidir.`
                    : p.situacao === "nao_registrado" ? "Ainda não registrada na ficha. As datas das rodadas só são gravadas com confirmação específica."
                    : "Informação de apoio para conferir a rodada."}</p>
                  {p.evidencia && <p className="text-xs italic text-muted-foreground border-l-2 border-border pl-2 whitespace-pre-wrap break-words">"{p.evidencia}"</p>}
                </li>
              ))}
            </ul>
          )}
          <Bloco q={rodadasQ} vazio="Datas ainda não extraídas">
            <div className="space-y-2">
              {(rodadasQ.data ?? []).map((r) => {
                const emAndamento = vig === r && (r.abertura ? new Date(r.abertura).getTime() <= agora : true) && (r.prazo_fim ? new Date(r.prazo_fim).getTime() >= agora : true);
                const futura = r.abertura && new Date(r.abertura).getTime() > agora;
                return (
                  <div key={r.id ?? r.ordem} className={`rounded-xl border p-3 ${emAndamento ? "border-primary bg-primary/5" : "border-border"}`}>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium text-sm text-foreground">{r.ordem}ª chamada</span>
                      {emAndamento && <Badge>Vigente</Badge>}
                      {futura && <Badge variant="outline">Inscrições abrem em {fmtData(r.abertura)}</Badge>}
                    </div>
                    <p className="text-sm text-muted-foreground mt-1">Abertura: {fmtData(r.abertura, true)} · Prazo final: {fmtData(r.prazo_fim, true)}</p>
                    {r.texto_original && <p className="text-xs text-muted-foreground mt-1 italic whitespace-pre-wrap">"{r.texto_original}"</p>}
                  </div>
                );
              })}
            </div>
          </Bloco>
        </CardContent>
      </Card>

      {sugestoes.rodadas && <OperonIARodadas editalId={edital.id} sugestao={sugestoes.rodadas} sobrescrever={iaSobrescrever} concluir={() => concluirSugestao("rodadas")} onPending={acompanharRodadas} />}

      <ValorCuradoria edital={estado} onDirtyChange={setValorDirty} onEntradaChange={setEntradaValor}
        sugestaoValor={sugestoes.valor_total_reais} sugestaoTipo={sugestoes.valor_tipo}
        concluirSugestoes={() => setSugestoes(c => { const n = { ...c }; delete n.valor_total_reais; delete n.valor_tipo; return n; })} />

      <Card className="rounded-xl">
        <CardHeader><CardTitle className="text-base">Detalhes complementares</CardTitle></CardHeader>
        <CardContent><fieldset disabled={busy} className="space-y-3">
          {(["objetivo", "requisitos_ies", "contrapartida"] as const).map((c) => (
            <Recolhivel key={c} titulo={rotuloDe(c)} selo={ROTULO_TELA[tela(c)]} critico={critico(c) || (c === "objetivo" && objetivoBloqueiaPublicacao)} abertoInicial={c === "objetivo"}>
              {campoTexto(c)}
              {c === "contrapartida" && revisao.contrapartidas.map((k) => (
                <div key={k.id} data-bloco="contrapartida-estruturada" className="space-y-1 rounded-xl border border-border p-3 text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-medium text-foreground">Contrapartida estruturada</p>
                    <Badge variant="outline">Proposta do Hermes, somente consulta</Badge>
                  </div>
                  <p className="text-foreground">Exigência: {k.exigencia}{k.modalidade ? `, modalidade ${k.modalidade}` : ""}</p>
                  {k.lacuna && <p className="text-xs text-warning-foreground break-words">{k.lacuna}</p>}
                  {k.evidencia && <p className="text-xs italic text-muted-foreground border-l-2 border-border pl-2 whitespace-pre-wrap break-words">"{k.evidencia}"</p>}
                  <p className="text-xs text-muted-foreground">Informação desconhecida não equivale a dispensa. A revisão estruturada ainda não está habilitada nesta tela.</p>
                </div>
              ))}
            </Recolhivel>
          ))}
        </fieldset></CardContent>
      </Card>

      {curadorQ.data === true && <Card className="rounded-xl">
        <CardHeader><CardTitle className="text-base">Complementar com IA (opcional)</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <p className="text-sm text-muted-foreground">Use apenas para completar o que o Hermes não extraiu ou para pedir nova análise. O que já está carregado ou editado nesta tela é preservado.</p>
          <div className="flex flex-wrap items-center gap-3">
            <Button variant="outline" disabled={busy || sugestoesPendentes} onClick={() => iaMut.mutate()}>
              {iaMut.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Sparkles className="mr-2 h-4 w-4" />}{iaMut.isPending ? "Gerando sugestões…" : "Gerar com IA"}
            </Button>
            <div className="flex items-center gap-2"><Switch id="ia-sobrescrever" checked={sobrescrever} onCheckedChange={setSobrescrever} disabled={busy || sugestoesPendentes} /><Label htmlFor="ia-sobrescrever">Sobrescrever campos já preenchidos</Label></div>
            {iaMut.data?.free_model_daily_requests && <span className="text-xs text-muted-foreground tabular-nums">{iaMut.data.free_model_daily_requests.remaining} requisições gratuitas restantes</span>}
          </div>
          <p className="text-xs text-muted-foreground">Conteúdo gerado por IA, confira com o edital</p>
          {iaMut.data && <p className="text-xs text-muted-foreground break-all">Modelo utilizado: {iaMut.data.modelo}</p>}
          {sugestoesPendentes && <p className="text-sm text-primary">Aceite ou descarte cada sugestão antes de salvar. As datas exigem confirmação própria.</p>}
        </CardContent>
      </Card>}

      <Card className="rounded-xl">
        <CardHeader><CardTitle className="text-base">Documentos</CardTitle></CardHeader>
        <CardContent>
          <Bloco q={docsQ} vazio="Nenhum documento">
            <div className="space-y-2">
              {(docsQ.data ?? []).map((d) => {
                const dest = DESTAQUE.includes(String(d.tipo ?? "").toLowerCase());
                return (
                  <div key={d.id} className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3 ${dest ? "border-destructive/50" : "border-border"}`}>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge variant={dest ? "destructive" : "secondary"}>{d.tipo ?? "Documento"}</Badge>
                        {d.versao != null && <span className="text-xs text-muted-foreground">v{d.versao}</span>}
                        {d.substituido && <Badge variant="outline">Substituído</Badge>}
                      </div>
                      <p className="text-sm text-foreground mt-1 break-words">{d.rotulo ?? "-"}</p>
                      <p className="text-xs text-muted-foreground">{fmtData(d.publicado_em)}</p>
                    </div>
                    {d.url && (
                      <Button asChild variant="outline" size="sm">
                        <a href={d.url} target="_blank" rel="noopener noreferrer"><Download className="w-4 h-4 mr-1" /> Baixar</a>
                      </Button>
                    )}
                  </div>
                );
              })}
            </div>
          </Bloco>
        </CardContent>
      </Card>

      <Card className="rounded-xl">
        <CardHeader><CardTitle className="text-base">Linha do tempo</CardTitle></CardHeader>
        <CardContent>
          <Bloco q={evQ} vazio="Nenhum evento">
            <ol className="space-y-3 border-l border-border pl-4">
              {(evQ.data ?? []).map((ev) => (
                <li key={ev.id} className="text-sm">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-medium text-foreground">{EVENTOS[ev.tipo] ?? ev.tipo}</span>
                    {ev.origem === "carga_inicial" && <Badge variant="outline">Carga inicial</Badge>}
                    <span className="text-xs text-muted-foreground">{fmtData(ev.ocorrido_em, true)}</span>
                  </div>
                  {(ev.valor_anterior || ev.valor_novo) && (
                    <p className="text-xs text-muted-foreground mt-0.5 break-words">
                      {ev.valor_anterior ?? "-"} → {ev.valor_novo ?? "-"}
                    </p>
                  )}
                </li>
              ))}
            </ol>
          </Bloco>
        </CardContent>
      </Card>

      <div className="flex flex-wrap gap-2 sticky bottom-0 bg-background py-3">
        {acompanhamentoConfirmado(edital) && <span className="w-full text-sm text-muted-foreground">Acompanhamento CONFAP confirmado: fora do trabalho pendente; publicação e arquivamento não autorizados.</span>}
        {dirty && <span className="w-full text-sm text-warning-foreground" role="status">Alterações não salvas</span>}
        {pendentes.length > 0 && <span className="w-full text-sm text-muted-foreground" role="status">{pendentes.length === 1 ? "1 sugestão do Hermes ainda não revisada fica fora do salvamento." : `${pendentes.length} sugestões do Hermes ainda não revisadas ficam fora do salvamento.`}</span>}
        <Button variant={publicado && !dirty ? "outline" : "default"} disabled={acompanhamentoConfirmado(edital) || busy || sugestoesPendentes || objetivoBloqueiaPublicacao || (publicado ? !dirty : rodadasQ.isLoading || rodadasQ.isError)} onClick={() => {
          if (publicado) { mut.mutate("salvar_publicado"); return; }
          if (exigeConfirmacaoSemRodadas(edital.situacao, rodadasQ.data ?? [])) setConfirmarPublicacao(true);
          else mut.mutate("publicar");
        }}>
          {mut.isPending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}{publicado ? dirty ? "Salvar alterações publicadas" : "Publicado ✓" : "Aprovar e publicar"}
        </Button>
        <AlertDialog open={confirmarPublicacao} onOpenChange={setConfirmarPublicacao}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Publicar sem datas de inscrição?</AlertDialogTitle>
              <AlertDialogDescription>Este edital está sem datas de inscrição. Publicar mesmo assim?</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancelar</AlertDialogCancel>
              <AlertDialogAction onClick={() => mut.mutate("publicar")}>Publicar mesmo assim</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
        {publicado ? <AlertDialog>
          <AlertDialogTrigger asChild><Button variant="outline" disabled={busy || sugestoesPendentes}>Despublicar</Button></AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader><AlertDialogTitle>Despublicar este edital?</AlertDialogTitle><AlertDialogDescription>O edital deixa de aparecer no portal dos usuários. Alterações não salvas permanecem no formulário.</AlertDialogDescription></AlertDialogHeader>
            <AlertDialogFooter><AlertDialogCancel>Cancelar</AlertDialogCancel><AlertDialogAction onClick={() => mut.mutate("despublicar")}>Despublicar</AlertDialogAction></AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog> : <Button variant="outline" disabled={busy || sugestoesPendentes} onClick={() => mut.mutate("revisao")}>
          {mut.isPending && mut.variables === "revisao" && <Loader2 className="w-4 h-4 mr-2 animate-spin" />} Salvar como em revisão
        </Button>}
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button variant="destructive" disabled={acompanhamentoConfirmado(edital) || busy || sugestoesPendentes}>Descartar</Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Descartar este edital?</AlertDialogTitle>
              <AlertDialogDescription>Ele sai da fila de curadoria, mas nenhum dado é apagado.</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancelar</AlertDialogCancel>
              <AlertDialogAction onClick={() => mut.mutate("descartar")}>Descartar</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </div>
  );
};

export default EditalCuradoriaDetail;
