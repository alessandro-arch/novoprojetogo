import { useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, CheckCircle2, Loader2, Sparkles, Send } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/hooks/use-toast";
import { useModoVisualizacao } from "@/lib/view-as";
import { previaIsolada } from "@/lib/operon-previa-isolada";
import FonteBadge from "@/components/operon/FonteBadge";
import { oe, type EditalRow } from "@/pages/editais/CuradoriaPage";
import { filaHomologacao, gravacaoHomologacao, type Conferencia, type EstadoCampo, type Preenchimento } from "@/lib/operon-homologacao";
import { preencherFicha } from "@/lib/operon-ia";

const INVALIDAR = ["oe-editais", "oe-contadores", "oe-extracoes", "oe-extracoes-lote", "oe-eventos", "oe-rodadas", "oe-preenchimento", "oe-portal-painel", "oe-portal-ficha"];
const ROTULO: Record<EstadoCampo, string> = { ok: "Preenchido", proposto: "Preenchido pela IA, aguarda homologação", nao_consta: "O edital não informa", conferir: "Conferir", falta: "Falta" };
/** Segunda leitura só para o que faltou na primeira. */
const LEITURAS = 2;
interface Andamento { feitos: number; total: number; titulo: string; falhas: { titulo: string; erro: string }[]; parou?: string }

const HomologacaoLote = ({ editais, bloqueado, onAbrir }: { editais: EditalRow[]; bloqueado: boolean; onAbrir: (id: string) => void }) => {
  const { user } = useAuth();
  const { toast } = useToast();
  const qc = useQueryClient();
  const simulando = useModoVisualizacao();
  const travado = bloqueado || simulando || previaIsolada();
  const [aba, setAba] = useState<"prontas" | "pendentes">("prontas");
  const [fora, setFora] = useState<string[]>([]);
  const [confirmar, setConfirmar] = useState(false);
  const [andamento, setAndamento] = useState<Andamento | null>(null);
  const [falhas, setFalhas] = useState<{ titulo: string; erro: string }[]>([]);
  const parar = useRef(false);

  const iaQ = useQuery({
    queryKey: ["oe-preenchimento"], retry: false,
    queryFn: async (): Promise<Preenchimento[] | null> => {
      const todas: Preenchimento[] = [];
      for (let de = 0; ; de += 1000) {
        const { data, error } = await oe.from("oe_preenchimento").select("edital_id, campo, estado, valor, trecho, motivo").order("edital_id").order("campo").range(de, de + 999);
        // Tela publicada antes da migração: avisa, sem quebrar a curadoria.
        if (error) { if (["42P01", "PGRST205"].includes(error.code)) return null; throw error; }
        todas.push(...(data as Preenchimento[]));
        if ((data as Preenchimento[]).length < 1000) return todas;
      }
    },
  });
  const linhas = useMemo(() => iaQ.data ?? [], [iaQ.data]);
  const fila = useMemo(() => filaHomologacao(editais, linhas), [editais, linhas]);
  const selecionadas = fila.prontas.filter(c => !fora.includes(c.edital.id));
  const novas = selecionadas.filter(c => c.edital.status_curadoria !== "publicado").length;
  const invalidar = () => Promise.all(INVALIDAR.map(k => qc.invalidateQueries({ queryKey: [k] })));

  const preencher = useMutation({
    mutationFn: async () => {
      parar.current = false;
      const alvos = fila.aPreencher.map(c => c.edital), erros: Andamento["falhas"] = [];
      let feitos = 0;
      for (const e of alvos) {
        if (parar.current) return { feitos, erros, parou: "Preenchimento interrompido. O que já foi lido está salvo." };
        setAndamento({ feitos, total: alvos.length, titulo: e.titulo, falhas: erros });
        try {
          for (let i = 0; i < LEITURAS; i++) if (!(await preencherFicha(e.id)).faltam.length) break;
        } catch (err) {
          const erro = err as Error & { status?: number };
          erros.push({ titulo: e.titulo, erro: erro.message });
          // Limite, chave ou ativação atingem todos os editais: insistir só gastaria tempo.
          if (erro.status === 429 || erro.status === 503) return { feitos, erros, parou: erro.message };
        }
        feitos++;
      }
      return { feitos, erros, parou: undefined as string | undefined };
    },
    onSuccess: ({ feitos, erros, parou }) => {
      setFalhas(erros);
      toast({ title: parou ? "Preenchimento parou antes do fim" : `${feitos} ${feitos === 1 ? "edital lido" : "editais lidos"} pela IA`, description: parou ?? (erros.length ? `${erros.length} não puderam ser lidos. Veja o motivo no painel.` : undefined), variant: parou ? "destructive" : undefined });
    },
    onSettled: async () => { await invalidar(); setAndamento(null); },
  });

  const homologar = useMutation({
    mutationFn: async () => {
      const erros: Andamento["falhas"] = [];
      let ok = 0;
      for (const c of selecionadas) {
        try {
          const agora = new Date().toISOString(), g = gravacaoHomologacao(c, linhas, agora, user?.id);
          // Datas primeiro: a ficha nunca vai ao ar sem o prazo que foi homologado com ela.
          if (g.rodadas.length) { const { error } = await oe.from("oe_rodada").insert(g.rodadas); if (error) throw error; }
          if (Object.keys(g.edital).length) {
            const { data, error } = await oe.from("oe_edital").update(g.edital).eq("id", c.edital.id).eq("status_curadoria", c.edital.status_curadoria).select("id");
            if (error) throw error;
            if (!data?.length) throw new Error("A ficha mudou de situação. Atualize a página.");
          }
          if (g.campos.length) { const { error } = await oe.from("oe_preenchimento").update({ estado: "preenchido", atualizado_em: agora }).eq("edital_id", c.edital.id).in("campo", g.campos); if (error) throw error; }
          ok++;
        } catch (e) { erros.push({ titulo: c.edital.titulo, erro: (e as Error).message }); }
      }
      return { ok, erros };
    },
    onSuccess: ({ ok, erros }) => {
      setFalhas(erros); setFora([]); setConfirmar(false);
      toast({ title: `${ok} ${ok === 1 ? "ficha homologada" : "fichas homologadas"}`, description: erros.length ? `${erros.length} não foram concluídas. Veja o motivo no painel.` : undefined, variant: erros.length ? "destructive" : undefined });
    },
    onSettled: invalidar,
  });
  const ocupado = preencher.isPending || homologar.isPending;

  const item = (c: Conferencia) => {
    const e = c.edital;
    return (
      <li key={e.id} data-testid={`homologar-${e.id}`} className="flex gap-3 rounded-xl border border-border bg-card p-3">
        {c.pronta && <Checkbox className="mt-1 h-5 w-5" checked={!fora.includes(e.id)} disabled={ocupado} onCheckedChange={v => setFora(f => v === true ? f.filter(x => x !== e.id) : [...f, e.id])} aria-label={`Homologar ${e.titulo}`} />}
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <FonteBadge slug={e.oe_fonte?.slug} nome={e.oe_fonte?.nome} />
            <Badge variant="secondary">{e.status_curadoria === "publicado" ? "Já no portal" : "Nova"}</Badge>
            <span className="text-xs tabular-nums text-muted-foreground">{c.prontos} de {c.itens.length} campos</span>
          </div>
          <p className="break-words text-sm font-medium text-foreground">{e.titulo}</p>
          {c.pendencias.map(p => <p key={p.campo} className="flex gap-2 text-sm text-foreground"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden="true" /><span className="min-w-0 break-words"><span className="font-medium">{p.rotulo}:</span> {p.motivo}</span></p>)}
          <details className="text-sm">
            <summary className="min-h-11 cursor-pointer py-2 text-primary underline-offset-4 hover:underline">Ver a ficha completa</summary>
            <dl className="space-y-2">
              {c.itens.map(i => (
                <div key={i.campo} className="border-l-2 border-border pl-3">
                  <dt className="text-xs text-muted-foreground">{i.rotulo}{i.estado !== "ok" && ` · ${ROTULO[i.estado]}`}</dt>
                  {i.valor && <dd className="whitespace-pre-line break-words text-foreground">{i.valor}</dd>}
                  {i.trecho && <dd className="break-words text-xs text-muted-foreground">No edital: "{i.trecho}"</dd>}
                </div>
              ))}
            </dl>
          </details>
          <Button variant="link" size="sm" className="h-auto p-0" disabled={ocupado} onClick={() => onAbrir(e.id)}>{c.pronta ? "Abrir ficha" : "Corrigir na ficha"}</Button>
        </div>
      </li>
    );
  };
  const lista = aba === "prontas" ? fila.prontas : fila.pendentes;

  return (
    <Card data-testid="homologacao-lote">
      <CardHeader className="space-y-1">
        <CardTitle className="text-lg font-heading">Preencher e homologar em bloco</CardTitle>
        <CardDescription>A IA lê os documentos do edital e preenche a ficha. Você confere as prontas e publica todas de uma vez.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {iaQ.isLoading ? <Skeleton className="h-24 w-full" />
          : iaQ.isError ? <div className="space-y-2"><p className="text-sm text-destructive">Não foi possível carregar o preenchimento: {(iaQ.error as Error).message}</p><Button variant="outline" size="sm" onClick={() => iaQ.refetch()}>Tentar novamente</Button></div>
          : iaQ.data === null ? <p className="text-sm text-muted-foreground">O preenchimento automático ainda não foi ativado no banco.</p>
          : <>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p data-testid="homologacao-resumo" className="text-sm text-foreground">{fila.prontas.length} {fila.prontas.length === 1 ? "ficha pronta" : "fichas prontas"} para homologar · {fila.pendentes.length} com pendência</p>
              {preencher.isPending
                ? <Button variant="outline" onClick={() => { parar.current = true; }}>Parar após este edital</Button>
                : <Button variant={fila.prontas.length ? "outline" : "default"} disabled={travado || ocupado || !fila.aPreencher.length} onClick={() => preencher.mutate()}><Sparkles className="mr-2 h-4 w-4" />Preencher com IA ({fila.aPreencher.length})</Button>}
            </div>
            {andamento && (
              <div role="status" className="space-y-2 rounded-lg border border-border bg-muted p-3 text-sm">
                <p className="flex items-center gap-2 text-foreground"><Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />Lendo {andamento.feitos + 1} de {andamento.total}: {andamento.titulo}</p>
                <Progress value={(andamento.feitos / Math.max(andamento.total, 1)) * 100} />
                <p className="text-xs text-muted-foreground">Mantenha esta página aberta. Cada edital lido já fica salvo.</p>
              </div>
            )}
            {falhas.length > 0 && !ocupado && (
              <div role="alert" className="space-y-1 rounded-lg border border-destructive/40 p-3 text-sm">
                {falhas.map((f, i) => <p key={i} className="break-words text-foreground"><span className="font-medium">{f.titulo}:</span> {f.erro}</p>)}
                <Button variant="ghost" size="sm" onClick={() => setFalhas([])}>Fechar</Button>
              </div>
            )}
            {bloqueado && !simulando && <p className="text-sm text-muted-foreground">Salve ou descarte as alterações da ficha aberta antes de usar o bloco.</p>}
            <Tabs value={aba} onValueChange={v => setAba(v as typeof aba)}>
              <TabsList aria-label="Fichas para homologar" className="h-auto flex flex-wrap justify-start gap-1">
                <TabsTrigger value="prontas" className="min-h-11">Prontas <span className="ml-2 tabular-nums">{fila.prontas.length}</span></TabsTrigger>
                <TabsTrigger value="pendentes" className="min-h-11">Precisam de você <span className="ml-2 tabular-nums">{fila.pendentes.length}</span></TabsTrigger>
              </TabsList>
            </Tabs>
            {aba === "prontas" && fila.prontas.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex min-h-11 items-center gap-2">
                  <Checkbox id="homologar-todas" className="h-5 w-5" checked={selecionadas.length === fila.prontas.length} disabled={ocupado} onCheckedChange={v => setFora(v === true ? [] : fila.prontas.map(c => c.edital.id))} />
                  <Label htmlFor="homologar-todas">Selecionar todas ({fila.prontas.length})</Label>
                </div>
                <Button disabled={!selecionadas.length || travado || ocupado} onClick={() => setConfirmar(true)}><Send className="mr-2 h-4 w-4" />Homologar e publicar ({selecionadas.length})</Button>
              </div>
            )}
            {lista.length === 0
              ? <p className="flex items-center gap-2 text-sm text-muted-foreground"><CheckCircle2 className="h-4 w-4" aria-hidden="true" />{aba === "prontas" ? "Nenhuma ficha pronta no momento." : "Nenhuma ficha com pendência."}</p>
              : <ul className="max-h-[70vh] space-y-2 overflow-y-auto pr-1">{lista.map(item)}</ul>}
          </>}
      </CardContent>
      <AlertDialog open={confirmar} onOpenChange={o => { if (!homologar.isPending) setConfirmar(o); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Homologar {selecionadas.length} {selecionadas.length === 1 ? "ficha" : "fichas"}?</AlertDialogTitle>
            <AlertDialogDescription>
              {novas > 0 && `${novas} ${novas === 1 ? "edital novo vai" : "editais novos vão"} para o portal. `}
              {selecionadas.length - novas > 0 && `${selecionadas.length - novas} já no portal ${selecionadas.length - novas === 1 ? "recebe" : "recebem"} os campos que faltavam. `}
              Textos já escritos pela curadoria não mudam. O valor preenchido pela IA aparece como não confirmado.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={homologar.isPending}>Voltar</AlertDialogCancel>
            <AlertDialogAction disabled={homologar.isPending} onClick={ev => { ev.preventDefault(); homologar.mutate(); }}>{homologar.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Homologar e publicar</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
};
export default HomologacaoLote;
