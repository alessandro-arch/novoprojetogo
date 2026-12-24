import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, ExternalLink, FileText, Loader2, ShieldAlert } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import FonteBadge from "@/components/operon/FonteBadge";
import MatrizElegibilidade, { EstadoBadge } from "@/components/operon/v21/Elegibilidade";
import { naturezasDoFiltro, ROTULO_ESTADO, ROTULO_NATUREZA, ROTULO_PAPEL, ROTULO_TIPO, type EstadoElegibilidade, type Natureza, type Papel, type TipoParticipante } from "@/lib/operon-v21";
import {
  agruparPorEdital, bloqueios, CAMPO_ELEGIBILIDADE, contrapartida, correcaoInicial, decidirElegibilidade, esferasCitadas, identificacaoExplicita,
  papelPendente, parceriaDaLinha, resumoPropostas, tipoParceria,
  type AcaoProposta, type Correcao, type DecisaoElegibilidade, type DocRef, type GrupoEdital, type LinhaExtracaoElegibilidade, type PropostaElegibilidade,
} from "@/lib/operon-propostas-elegibilidade";

const STATUS: Record<string, string> = { rascunho: "Rascunho", em_revisao: "Em revisão", publicado: "Publicado", descartado: "Descartado" };
const ROTULO_PARCERIA = { obrigatoria: "Parceria obrigatória", opcional: "Parceria opcional", indefinida: "Parceria: o documento não diz se é exigida" } as const;
const ROTULO_ESFERA = { federal: "federal", estadual: "estadual", municipal: "municipal" } as const;
const ROTULO_DECISAO = { aprovado: "Aprovada pela curadoria", editado: "Corrigida e aprovada pela curadoria", descartado: "Rejeitada pela curadoria" } as const;
const NATUREZAS_GERAIS: Natureza[] = ["publica", "privada_sem_fins_lucrativos", "privada_com_fins_lucrativos", "nao_informado"];

const LinkDoc = ({ d }: { d: DocRef }) => d.url
  ? <a href={d.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-sm font-medium text-primary underline underline-offset-2 break-words">
      {d.legenda}{d.versao && `, versão ${d.versao}`}<ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" /></a>
  : <span className="text-sm text-foreground">{d.legenda} (sem endereço registrado)</span>;

function Campo({ id, rotulo, children }: { id: string; rotulo: string; children: React.ReactNode }) {
  return <div className="space-y-1"><Label htmlFor={id}>{rotulo}</Label>{children}</div>;
}
function Escolha<T extends string>({ id, valor, opcoes, rotulos, onChange }: { id: string; valor: T; opcoes: T[]; rotulos: Record<string, string>; onChange: (v: T) => void }) {
  return <Select value={valor} onValueChange={v => onChange(v as T)}><SelectTrigger id={id}><SelectValue /></SelectTrigger>
    <SelectContent>{opcoes.map(o => <SelectItem key={o} value={o}>{rotulos[o]}</SelectItem>)}</SelectContent></Select>;
}

function FormCorrecao({ p, onSalvar, onCancelar }: { p: PropostaElegibilidade; onSalvar: (c: Correcao) => void; onCancelar: () => void }) {
  const [c, setC] = useState<Correcao>(() => correcaoInicial(p));
  const impedimentos = bloqueios(p, c);
  const naturezas = c.tipo_participante === "pesquisador" ? (["nao_aplicavel"] as Natureza[])
    : c.tipo_participante === "ict" || c.tipo_participante === "empresa" ? [...naturezasDoFiltro(c.tipo_participante), "nao_informado" as Natureza] : NATUREZAS_GERAIS;
  const trocarTipo = (tipo: TipoParticipante) => setC(a => ({ ...a, tipo_participante: tipo, natureza: tipo === "pesquisador" ? "nao_aplicavel" : tipo === "empresa" ? "privada_com_fins_lucrativos" : "nao_informado" }));
  return <div className="space-y-3 rounded-lg border border-border bg-muted p-3">
    <p className="text-sm font-medium text-foreground">Correção da curadoria</p>
    <div className="grid gap-3 sm:grid-cols-2">
      <Campo id={`tipo-${p.id}`} rotulo="Tipo de participante"><Escolha id={`tipo-${p.id}`} valor={c.tipo_participante} opcoes={Object.keys(ROTULO_TIPO) as TipoParticipante[]} rotulos={ROTULO_TIPO} onChange={trocarTipo} /></Campo>
      <Campo id={`papel-${p.id}`} rotulo="Papel"><Escolha id={`papel-${p.id}`} valor={c.papel} opcoes={Object.keys(ROTULO_PAPEL) as Papel[]} rotulos={ROTULO_PAPEL} onChange={papel => setC(a => ({ ...a, papel }))} /></Campo>
      <Campo id={`nat-${p.id}`} rotulo="Natureza jurídica"><Escolha id={`nat-${p.id}`} valor={c.natureza} opcoes={naturezas.includes(c.natureza) ? naturezas : [...naturezas, c.natureza]} rotulos={ROTULO_NATUREZA} onChange={natureza => setC(a => ({ ...a, natureza }))} /></Campo>
      <Campo id={`est-${p.id}`} rotulo="Classificação"><Escolha id={`est-${p.id}`} valor={c.estado} opcoes={Object.keys(ROTULO_ESTADO) as EstadoElegibilidade[]} rotulos={ROTULO_ESTADO} onChange={estado => setC(a => ({ ...a, estado }))} /></Campo>
      <Campo id={`cond-${p.id}`} rotulo="Condição"><Input id={`cond-${p.id}`} value={c.condicao} onChange={e => setC(a => ({ ...a, condicao: e.target.value }))} placeholder="Como está no documento" /></Campo>
      <Campo id={`terr-${p.id}`} rotulo="Exigência territorial"><Input id={`terr-${p.id}`} value={c.territorio} onChange={e => setC(a => ({ ...a, territorio: e.target.value }))} placeholder="Ex.: BR, ES ou sem_exigencia" /></Campo>
    </div>
    {papelPendente(p) && <div className="flex items-start gap-2">
      <Checkbox id={`conf-${p.id}`} checked={c.papelConferido} onCheckedChange={v => setC(a => ({ ...a, papelConferido: v === true }))} className="mt-0.5" />
      <Label htmlFor={`conf-${p.id}`} className="font-normal leading-snug">Conferi no documento oficial que o papel acima está expresso.</Label>
    </div>}
    {impedimentos.length > 0 && <ul className="space-y-1 text-sm text-foreground" aria-label="O que falta para aprovar">
      {impedimentos.map(t => <li key={t} className="flex gap-2"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning-foreground" aria-hidden="true" /><span>{t}</span></li>)}
    </ul>}
    <div className="flex flex-wrap gap-2">
      <Button size="sm" disabled={impedimentos.length > 0} onClick={() => onSalvar(c)}>Aprovar com esta correção</Button>
      <Button size="sm" variant="ghost" onClick={onCancelar}>Cancelar</Button>
    </div>
  </div>;
}

function CartaoProposta({ p, decisao, onDecidir, onDesfazer }: {
  p: PropostaElegibilidade; decisao?: DecisaoElegibilidade; onDecidir: (p: PropostaElegibilidade, acao: AcaoProposta, c?: Correcao) => void; onDesfazer: (id: string) => void;
}) {
  const [corrigindo, setCorrigindo] = useState(false);
  const impedimentos = bloqueios(p);
  const parceria = parceriaDaLinha(p);
  const identificacao = identificacaoExplicita(p);
  const esferas = esferasCitadas(p);
  const titulo = `${ROTULO_TIPO[p.tipo_participante]}${p.tipo_participante === "outra" ? `: ${identificacao ?? "sem identificação"}` : ""}`;
  return <article className="space-y-3 rounded-xl border border-border p-3" aria-label={`${titulo} como ${ROTULO_PAPEL[p.papel].toLowerCase()}`}>
    <div className="flex flex-wrap items-start justify-between gap-2">
      <div className="space-y-1">
        <h4 className="text-sm font-semibold text-foreground">{titulo} <span className="font-normal text-muted-foreground">como {ROTULO_PAPEL[p.papel].toLowerCase()}{papelPendente(p) && " (papel a confirmar)"}</span></h4>
        <p className="text-sm text-muted-foreground">{ROTULO_NATUREZA[p.natureza]}</p>
      </div>
      <div className="flex flex-wrap gap-1.5">
        <EstadoBadge estado={p.estado} />
        {parceria && <Badge variant="outline" className={parceria === "obrigatoria" ? "border-warning/60 bg-warning-light text-foreground" : parceria === "indefinida" ? "border-dashed" : ""}>{ROTULO_PARCERIA[parceria]}</Badge>}
      </div>
    </div>
    <dl className="grid gap-x-4 gap-y-1 text-sm sm:grid-cols-2">
      <div><dt className="inline font-medium text-foreground">Condição: </dt><dd className="inline text-muted-foreground">{p.condicao ?? "nenhuma registrada nesta classificação"}</dd></div>
      <div><dt className="inline font-medium text-foreground">Exigência territorial: </dt><dd className="inline text-muted-foreground">{p.territorio ?? "não informada na proposta"}</dd></div>
      {p.observacao && <div className="sm:col-span-2"><dt className="inline font-medium text-foreground">Observação do coletor: </dt><dd className="inline text-muted-foreground">{p.observacao}</dd></div>}
      {p.pendencia && <div className="sm:col-span-2"><dt className="inline font-medium text-foreground">Pendência: </dt><dd className="inline text-muted-foreground">{p.pendencia}</dd></div>}
    </dl>
    {esferas.length > 0 && <p className="rounded-lg border border-border bg-accent p-2 text-sm text-foreground">
      Exigência específica para ICT pública {esferas.map(e => ROTULO_ESFERA[e]).join(" e ")}. Ela não se aplica às demais esferas públicas, que não são citadas neste trecho.</p>}
    <figure className="space-y-1.5 rounded-lg border border-border bg-card p-3">
      <figcaption className="text-xs font-medium text-muted-foreground">Evidência documental{p.confianca && `, confiança ${p.confianca}`}{p.pagina != null && `, página ${p.pagina}`}</figcaption>
      {p.evidencia ? <blockquote className="border-l-2 border-border pl-2 text-sm text-foreground break-words">{p.evidencia}</blockquote>
        : <p className="text-sm text-destructive">Sem trecho de evidência.</p>}
      {p.documento && <LinkDoc d={p.documento} />}
    </figure>
    {decisao
      ? <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-2">
          <Badge variant={decisao.status === "descartado" ? "secondary" : "default"}>{ROTULO_DECISAO[decisao.status]}</Badge>
          <Button size="sm" variant="ghost" onClick={() => onDesfazer(p.id)}>Desfazer</Button>
        </div>
      : <div className="space-y-3 border-t border-border pt-2">
          <Badge variant="outline" className="border-dashed">Proposta do Hermes, não revisada</Badge>
          {impedimentos.length > 0 && !corrigindo && <ul className="space-y-1 text-sm text-foreground" aria-label="Por que não pode ser aprovada como está">
            {impedimentos.map(t => <li key={t} className="flex gap-2"><ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" /><span>{t}</span></li>)}
          </ul>}
          {corrigindo
            ? <FormCorrecao p={p} onCancelar={() => setCorrigindo(false)} onSalvar={c => { onDecidir(p, "corrigir", c); setCorrigindo(false); }} />
            : <div className="flex flex-wrap gap-2">
                <Button size="sm" disabled={impedimentos.length > 0} onClick={() => onDecidir(p, "aprovar")}>Aprovar</Button>
                <Button size="sm" variant="outline" onClick={() => setCorrigindo(true)}>Corrigir</Button>
                <Button size="sm" variant="ghost" onClick={() => onDecidir(p, "rejeitar")}>Rejeitar</Button>
              </div>}
        </div>}
  </article>;
}

function CartaoEdital({ g, decisoes, onDecidir, onDesfazer }: { g: GrupoEdital; decisoes: Record<string, DecisaoElegibilidade>; onDecidir: (p: PropostaElegibilidade, a: AcaoProposta, c?: Correcao) => void; onDesfazer: (id: string) => void }) {
  const r = resumoPropostas(g.propostas);
  const condicoes = [...new Set(g.propostas.flatMap(p => p.condicoes_aplicaveis))];
  const cp = contrapartida(condicoes);
  const outras = condicoes.filter(c => !cp.declaracoes.includes(c) && !cp.criterios.includes(c));
  const documentos = [...new Map(g.propostas.flatMap(p => p.documento ? [p.documento] : []).map(d => [d.url ?? d.legenda, d])).values()];
  const retificacoes = [...new Map(g.propostas.flatMap(p => p.retificacoes).map(d => [d.url ?? d.legenda, d])).values()];
  const confirmadas = g.propostas.flatMap(p => decisoes[p.id]?.linha ? [decisoes[p.id].linha!] : []);
  return <Card>
    <CardHeader className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <FonteBadge slug={g.edital.oe_fonte?.slug} nome={g.edital.oe_fonte?.nome} />
        <Badge variant="outline">{STATUS[g.edital.status_curadoria] ?? g.edital.status_curadoria}</Badge>
        {g.edital.numero && <span className="text-xs text-muted-foreground">{g.edital.numero}</span>}
      </div>
      <CardTitle className="text-base leading-snug">{g.edital.titulo}</CardTitle>
      <p className="text-sm text-muted-foreground">{r.total} classificações propostas: {r.permitida} permitidas, {r.condicionada} condicionadas, {r.pendente} pendentes{r.restritiva > 0 && `, ${r.restritiva} restritivas`}. Nenhuma está aprovada.</p>
    </CardHeader>
    <CardContent className="space-y-5">
      <section className="space-y-2" aria-label="Documentos considerados">
        <h3 className="text-sm font-semibold text-foreground">Documentos considerados</h3>
        <ul className="space-y-1">
          {documentos.map(d => <li key={d.url ?? d.legenda} className="flex gap-2"><FileText className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" /><span><span className="text-xs text-muted-foreground">Documento base: </span><LinkDoc d={d} /></span></li>)}
          {retificacoes.map(d => <li key={d.url ?? d.legenda} className="flex gap-2"><FileText className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" /><span><span className="text-xs text-muted-foreground">Retificação: </span><LinkDoc d={d} /></span></li>)}
        </ul>
        {retificacoes.length === 0 && <p className="text-sm text-muted-foreground">Nenhuma retificação registrada nas propostas deste edital.</p>}
        {g.edital.url_oficial && /^https:\/\//.test(g.edital.url_oficial) && <a href={g.edital.url_oficial} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-sm text-primary underline underline-offset-2">Página oficial da chamada<ExternalLink className="h-3 w-3" aria-hidden="true" /></a>}
      </section>

      <section className="space-y-2" aria-label="Contrapartida">
        <h3 className="text-sm font-semibold text-foreground">Contrapartida</h3>
        {cp.situacao === "desconhecida"
          ? <p className="rounded-lg border border-dashed border-muted-foreground/60 p-3 text-sm text-foreground">Informação desconhecida: as propostas não tratam de contrapartida. Isso não significa que não há exigência.</p>
          : <dl className="space-y-2 rounded-lg border border-border p-3 text-sm">
              <div><dt className="font-medium text-foreground">Exigência</dt><dd className="text-muted-foreground">{cp.situacao === "obrigatoria" ? "Obrigatória" : cp.situacao === "nao_exigida" ? "O documento declara que não há exigência" : "Mencionada, sem declarar se é obrigatória"}{cp.modalidade && `, ${cp.modalidade.toLowerCase()}`}</dd>
                {cp.declaracoes.map(t => <dd key={t} className="text-muted-foreground break-words">“{t}”</dd>)}</div>
              <div><dt className="font-medium text-foreground">Critérios de cálculo</dt>
                {cp.criterios.length ? cp.criterios.map(t => <dd key={t} className="text-muted-foreground break-words">“{t}”</dd>) : <dd className="text-muted-foreground">Pendente: não informados na proposta.</dd>}</div>
              <div><dt className="font-medium text-foreground">Percentual da contrapartida</dt>
                {cp.percentuais.length ? cp.percentuais.map(t => <dd key={t} className="text-muted-foreground">{t}</dd>) : <dd className="text-muted-foreground">{cp.situacao === "nao_exigida" ? "Não se aplica." : "Pendente: percentual ainda não informado. Não é ausência de exigência."}</dd>}</div>
            </dl>}
        {outras.length > 0 && <div className="space-y-1">
          <p className="text-sm font-medium text-foreground">Outras condições da chamada</p>
          <ul className="space-y-1 text-sm text-muted-foreground">{outras.map(t => { const tp = tipoParceria(t); return <li key={t} className="break-words">{t}{tp && <Badge variant="outline" className="ml-2">{ROTULO_PARCERIA[tp]}</Badge>}</li>; })}</ul>
        </div>}
      </section>

      <section className="space-y-3" aria-label="Classificações propostas">
        <h3 className="text-sm font-semibold text-foreground">Classificações propostas</h3>
        {g.propostas.map(p => <CartaoProposta key={p.id} p={p} decisao={decisoes[p.id]} onDecidir={onDecidir} onDesfazer={onDesfazer} />)}
        {g.ilegiveis.map(i => <div key={i.id} role="alert" className="space-y-1 rounded-xl border-2 border-dashed border-destructive p-3 text-sm">
          <p className="font-semibold text-foreground">Proposta que não pôde ser lida</p><p className="text-foreground">{i.erro}</p>
          {i.bruto && <pre className="max-h-40 overflow-auto whitespace-pre-wrap break-words rounded bg-muted p-2 text-xs text-muted-foreground">{i.bruto}</pre>}
        </div>)}
      </section>

      <section className="space-y-2" aria-label="Matriz definitiva">
        <h3 className="text-sm font-semibold text-foreground">Matriz definitiva deste edital</h3>
        {confirmadas.length
          ? <MatrizElegibilidade linhas={confirmadas} documentos={[]} curadoria />
          : <p className="text-sm text-muted-foreground">Vazia. Só entra aqui o que a curadoria aprovar ou corrigir. Proposta pendente não conta como elegibilidade confirmada.</p>}
      </section>
    </CardContent>
  </Card>;
}

/** Lista de propostas e decisões. As decisões ficam só nesta sessão: a matriz definitiva ainda não existe no banco. */
export function PropostasElegibilidadeLista({ linhas, curador }: { linhas: LinhaExtracaoElegibilidade[]; curador: string }) {
  const { toast } = useToast();
  const grupos = useMemo(() => agruparPorEdital(linhas), [linhas]);
  const [decisoes, setDecisoes] = useState<Record<string, DecisaoElegibilidade>>({});
  const r = resumoPropostas(grupos.flatMap(g => g.propostas));
  const revisadas = Object.keys(decisoes).length;
  const decidir = (p: PropostaElegibilidade, acao: AcaoProposta, c?: Correcao) => {
    try {
      const d = decidirElegibilidade(p, acao, curador, c);
      setDecisoes(a => ({ ...a, [p.id]: d }));
      toast({ title: ROTULO_DECISAO[d.status], description: "Registrada só nesta prévia. Nada foi gravado no banco." });
    } catch (e) { toast({ title: "Não foi possível decidir", description: (e as Error).message, variant: "destructive" }); }
  };
  if (!grupos.length) return <p className="text-sm text-muted-foreground">Nenhuma proposta de elegibilidade aguardando revisão.</p>;
  return <div className="space-y-4">
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-5" aria-label="Resumo das propostas">
      {([["Editais", r.editais], ["Propostas", r.total], ["Permitidas", r.permitida], ["Condicionadas", r.condicionada], ["Pendentes", r.pendente]] as const).map(([rotulo, n]) =>
        <div key={rotulo} className="rounded-xl border border-border bg-card p-3"><p className="text-xs text-muted-foreground">{rotulo}</p><p className="text-xl font-bold text-foreground">{n}</p></div>)}
    </div>
    <p className="text-sm text-muted-foreground">{revisadas} de {r.total} revisadas nesta sessão. Nenhuma proposta é aprovada automaticamente.</p>
    {grupos.map(g => <CartaoEdital key={g.edital.id} g={g} decisoes={decisoes} onDecidir={decidir}
      onDesfazer={id => setDecisoes(a => { const { [id]: _, ...resto } = a; return resto; })} />)}
  </div>;
}

/** Leitura real, somente consulta, das propostas pendentes do coletor. Não há escrita nesta tela. */
export default function PropostasElegibilidade() {
  const { user } = useAuth();
  const q = useQuery({
    queryKey: ["oe-propostas-elegibilidade", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase.from("oe_extracao")
        .select("id, edital_id, campo, valor, trecho_origem, url_origem, pagina, confianca, status, created_at, oe_edital!inner(id, numero, ano, titulo, status_curadoria, url_oficial, oe_fonte(slug, nome))")
        .eq("campo", CAMPO_ELEGIBILIDADE).eq("status", "pendente").order("created_at", { ascending: true });
      if (error) throw error;
      return (data ?? []) as unknown as LinhaExtracaoElegibilidade[];
    },
  });
  if (q.isLoading) return <p className="flex items-center gap-2 text-sm text-muted-foreground" role="status"><Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />Carregando propostas do Hermes</p>;
  if (q.isError) return <div role="alert" className="space-y-2 rounded-xl border border-destructive/50 p-4 text-sm text-foreground">
    <p>Não foi possível ler as propostas. Confira se a sua conta tem acesso de curadoria.</p>
    <Button size="sm" variant="outline" onClick={() => q.refetch()}>Tentar de novo</Button>
  </div>;
  return <PropostasElegibilidadeLista linhas={q.data ?? []} curador={user?.user_metadata?.full_name || user?.email || "Curadoria"} />;
}
