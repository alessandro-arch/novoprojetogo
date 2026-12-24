import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { AlertTriangle, CheckCircle2, ExternalLink, FileText } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import FonteBadge from "@/components/operon/FonteBadge";
import MatrizElegibilidade from "@/components/operon/v21/Elegibilidade";
import Cronograma from "@/components/operon/v21/Cronograma";
import { cn } from "@/lib/utils";
import {
  atualizacoesPendentes, CAMPO_PUBLICADO, confirmarElegibilidade, decidirProposta, linkEvidencia, pendenciasPublicacao,
  propostaSemEquivalentePublicado, rodadasDeInscricao, ROTULO_PROPOSTA_RESTRICAO, ROTULO_RESTRICAO, type FichaV21, type PropostaExtracao,
} from "@/lib/operon-v21";
import { AGORA_EXEMPLO, CURADORA_EXEMPLO, FICHAS_EXEMPLO } from "@/lib/operon-v21-exemplos";

const STATUS: Record<string, string> = { rascunho: "Rascunho", em_revisao: "Em revisão", publicado: "Publicado", descartado: "Descartado" };
const ROTULO_CAMPO: Record<string, string> = { restricao_ies: "Restrição para IES", hora_declarada: "Horário limite da submissão" };
const brl = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const rotuloValor = (campo: string, v: string | null) => v == null || v === "" ? "em branco" : campo === "restricao_ies" ? ROTULO_PROPOSTA_RESTRICAO[v] ?? v : v;
const quando = (iso: string) => new Date(iso).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });

function Proposta({ ficha, p, onDecidir }: { ficha: FichaV21; p: PropostaExtracao; onDecidir: (id: string, acao: "aceitar" | "editar" | "rejeitar", valor?: string, rodadaId?: string) => void }) {
  const campo = CAMPO_PUBLICADO[p.campo] ?? p.campo;
  const rodadas = rodadasDeInscricao(ficha.rodadas);
  const [editando, setEditando] = useState(false);
  const [valor, setValor] = useState(p.valor ?? "");
  const [rodadaId, setRodadaId] = useState(rodadas[0]?.id ?? "");
  const aprovado = campo === "restricao_ies" ? ficha.restricao_ies : rodadas.find(r => r.id === rodadaId)?.hora_declarada ?? null;
  const link = linkEvidencia({ documento_id: p.documento_id, url: p.url_origem, pagina: p.pagina?.toString() ?? null }, ficha.documentos);
  const doc = ficha.documentos.find(d => d.id === p.documento_id);
  const pendente = p.status === "pendente";
  const semEquivalente = propostaSemEquivalentePublicado(p);
  return <div className="space-y-3 rounded-xl border border-border p-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <p className="text-sm font-semibold text-foreground">{ROTULO_CAMPO[campo] ?? campo}</p>
      <Badge variant={pendente ? "default" : "secondary"}>{pendente ? "Aguardando revisão" : p.status === "aprovado" ? "Aceita" : p.status === "editado" ? "Editada pela curadoria" : "Rejeitada"}</Badge>
    </div>
    <div className="grid gap-3 md:grid-cols-3">
      <div className="space-y-1 rounded-lg bg-muted p-3">
        <p className="text-xs font-medium text-muted-foreground">Sugerido pelo Hermes</p>
        <p className="text-sm font-medium text-foreground">{rotuloValor(campo, p.valor)}</p>
        <p className="text-xs text-muted-foreground">Confiança {p.confianca}</p>
      </div>
      <div className="space-y-1 rounded-lg border border-border p-3">
        <p className="text-xs font-medium text-muted-foreground">Evidência oficial</p>
        <p className="text-xs font-medium text-foreground">{[doc?.rotulo, p.pagina && `página ${p.pagina}`].filter(Boolean).join(", ")}</p>
        <blockquote className="border-l-2 border-border pl-2 text-sm text-muted-foreground break-words">{p.trecho_origem}</blockquote>
        <p className="text-xs text-muted-foreground">Trecho resumido pelo coletor. A prova é o documento.</p>
        {link && <Button asChild variant="link" size="sm" className="h-auto p-0 text-xs"><a href={link} target="_blank" rel="noopener noreferrer">Abrir o documento oficial neste ponto <ExternalLink className="ml-1 h-3 w-3" aria-hidden="true" /></a></Button>}
      </div>
      <div className="space-y-1 rounded-lg border border-border p-3">
        <p className="text-xs font-medium text-muted-foreground">Aprovado pela curadoria (publicado)</p>
        <p className="text-sm font-medium text-foreground">{rotuloValor(campo, aprovado)}</p>
        <p className="text-xs text-muted-foreground">A sugestão não altera este valor sozinha.</p>
      </div>
    </div>
    {pendente && semEquivalente && <p className="rounded-lg border border-border bg-accent p-2 text-sm text-foreground">Esta sugestão não tem valor equivalente no campo publicado. Registre a incompatibilidade na matriz abaixo, que a distingue de proibição, e use Editar para escolher o resumo publicado, ou rejeite.</p>}
    {pendente && <div className="space-y-3">
      {campo === "hora_declarada" && rodadas.length > 1 && <div className="space-y-1 max-w-xs">
        <Label htmlFor={`rod-${p.id}`}>Rodada a que o horário se refere</Label>
        <Select value={rodadaId} onValueChange={setRodadaId}><SelectTrigger id={`rod-${p.id}`}><SelectValue /></SelectTrigger>
          <SelectContent>{rodadas.map((r, i) => <SelectItem key={r.id} value={r.id}>Rodada {i + 1}</SelectItem>)}</SelectContent></Select>
      </div>}
      {editando && <div className="space-y-1 max-w-sm">
        <Label htmlFor={`val-${p.id}`}>Valor definido pela curadoria</Label>
        {campo === "restricao_ies"
          ? <Select value={valor} onValueChange={setValor}><SelectTrigger id={`val-${p.id}`}><SelectValue placeholder="Escolha" /></SelectTrigger>
              <SelectContent>{Object.entries(ROTULO_RESTRICAO).map(([v, r]) => <SelectItem key={v} value={v}>{r}</SelectItem>)}</SelectContent></Select>
          : <Input id={`val-${p.id}`} value={valor} onChange={ev => setValor(ev.target.value)} placeholder="Ex.: 17h59" />}
      </div>}
      <div className="flex flex-wrap gap-2">
        {editando
          ? <><Button size="sm" onClick={() => onDecidir(p.id, "editar", valor, rodadaId)}>Salvar valor editado</Button><Button size="sm" variant="ghost" onClick={() => setEditando(false)}>Cancelar</Button></>
          : <><Button size="sm" disabled={semEquivalente} onClick={() => onDecidir(p.id, "aceitar", undefined, rodadaId)}>Aceitar</Button>
              <Button size="sm" variant="outline" onClick={() => setEditando(true)}>Editar</Button>
              <Button size="sm" variant="outline" onClick={() => onDecidir(p.id, "rejeitar")}>Rejeitar</Button></>}
      </div>
    </div>}
  </div>;
}

const Secao = ({ titulo, children }: { titulo: string; children: React.ReactNode }) =>
  <Card className="rounded-xl"><CardHeader className="pb-3"><CardTitle className="text-base">{titulo}</CardTitle></CardHeader><CardContent className="space-y-4">{children}</CardContent></Card>;

export default function CuradoriaPrevia() {
  const { toast } = useToast();
  const [params, setParams] = useSearchParams();
  const [fichas, setFichas] = useState<FichaV21[]>(() => structuredClone(FICHAS_EXEMPLO));
  const ficha = fichas.find(f => f.id === params.get("ficha")) ?? fichas[0];
  const pendencias = pendenciasPublicacao(ficha);
  const atualizacoes = atualizacoesPendentes(ficha);
  const publicado = ficha.status_curadoria === "publicado";
  const trocar = (nova: FichaV21) => setFichas(l => l.map(f => f.id === nova.id ? nova : f));
  const tentar = (fn: () => FichaV21, ok: string) => {
    try { trocar(fn()); toast({ title: ok, description: "Somente nesta prévia. Nada foi gravado." }); }
    catch (e) { toast({ title: "Não foi possível concluir", description: e instanceof Error ? e.message : "Tente novamente.", variant: "destructive" }); }
  };
  const porProposta = ficha.propostas.find(p => p.campo === "valor_maximo_proposta");

  return <div className="grid gap-6 lg:grid-cols-[280px_1fr]">
    <nav aria-label="Fichas de exemplo" className="space-y-2">
      {fichas.map(f => {
        const n = pendenciasPublicacao(f).length;
        return <Button key={f.id} variant="outline" onClick={() => setParams(p => { p.set("ficha", f.id); return p; })} aria-current={f.id === ficha.id}
          className={cn("h-auto w-full flex-col items-start gap-1 whitespace-normal p-3 text-left", f.id === ficha.id && "border-primary bg-accent")}>
          <span className="flex flex-wrap gap-1.5"><FonteBadge slug={f.fonte.slug} nome={f.fonte.nome} /><Badge variant="secondary">{STATUS[f.status_curadoria]}</Badge>
            {n > 0 && <Badge variant="outline" className="border-destructive text-destructive">{n} pendência{n > 1 ? "s" : ""}</Badge>}</span>
          <span className="text-sm font-medium text-foreground line-clamp-2">{f.titulo}</span>
          <span className="text-xs text-muted-foreground">{f.numero}/{f.ano}</span>
        </Button>;
      })}
    </nav>

    <div className="min-w-0 space-y-4">
      <Card className="rounded-xl"><CardContent className="space-y-3 p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap gap-1.5"><FonteBadge slug={ficha.fonte.slug} nome={ficha.fonte.nome} /><Badge variant="secondary">{STATUS[ficha.status_curadoria]}</Badge></div>
            <h3 className="text-lg font-bold font-heading text-foreground break-words">{ficha.titulo}</h3>
            <p className="text-sm text-muted-foreground">{ficha.numero}/{ficha.ano}</p>
          </div>
          {!publicado && <Button disabled={pendencias.length > 0} onClick={() => { trocar({ ...ficha, status_curadoria: "publicado" }); toast({ title: "Publicado nesta prévia", description: "Nada foi gravado." }); }}>Publicar</Button>}
        </div>
        {atualizacoes.map(a => <div key={a.documento.id} role="status" className="flex gap-2 rounded-lg border border-warning/60 bg-warning-light p-3 text-sm text-foreground">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning-foreground" aria-hidden="true" />
          <p><span className="font-medium">Atualização oficial pendente de revisão.</span> {a.documento.rotulo} pode alterar: {a.campos.map(c => ROTULO_CAMPO[c] ?? c).join(", ")}. A última versão aprovada continua publicada.</p>
        </div>)}
        {pendencias.length > 0
          ? <div role="alert" className="space-y-1 rounded-lg border border-destructive/50 bg-destructive/10 p-3 text-sm text-foreground">
              <p className="font-medium">{publicado ? "Ficha publicada com pendências. Ela continua no ar; nada é despublicado automaticamente." : "Publicação bloqueada. A mesma regra vale no banco, não só neste botão."}</p>
              <ul className="list-disc pl-5">{pendencias.map(p => <li key={p.codigo}>{p.texto}</li>)}</ul>
            </div>
          : <p className="flex items-center gap-2 text-sm text-muted-foreground"><CheckCircle2 className="h-4 w-4 text-success" aria-hidden="true" />Sem pendências para publicação.</p>}
      </CardContent></Card>

      <Secao titulo="Resumo e objetivo">
        <div><p className="text-xs font-medium text-muted-foreground">Resumo</p><p className="text-sm text-foreground">{ficha.resumo_tldr ?? "Ainda não escrito."}</p></div>
        <div><p className="text-xs font-medium text-muted-foreground">Objetivo</p><p className="text-sm text-foreground">{ficha.objetivo ?? "Ainda não escrito."}</p></div>
      </Secao>

      <Secao titulo="Elegibilidade e requisitos institucionais">
        <div className="grid gap-3 sm:grid-cols-2 text-sm">
          <div><p className="text-xs font-medium text-muted-foreground">Restrição para IES (publicado)</p><p className="text-foreground">{rotuloValor("restricao_ies", ficha.restricao_ies)}</p></div>
          <div><p className="text-xs font-medium text-muted-foreground">Requisitos da instituição</p><p className="text-foreground">{ficha.requisitos_ies ?? "em branco"}</p></div>
        </div>
        {ficha.propostas.filter(p => p.campo === "restricao_ies_sugerida").map(p =>
          <Proposta key={p.id} ficha={ficha} p={p} onDecidir={(id, acao, valorEditado, rodadaId) => tentar(() => decidirProposta(ficha, id, { acao, valorEditado, rodadaId, curador: CURADORA_EXEMPLO }), "Decisão registrada")} />)}
        <MatrizElegibilidade linhas={ficha.elegibilidade} documentos={ficha.documentos} curadoria
          onConfirmar={id => tentar(() => confirmarElegibilidade(ficha, id, CURADORA_EXEMPLO), "Classificação confirmada")} />
      </Secao>

      <Secao titulo="Recursos financeiros">
        <div className="grid gap-3 sm:grid-cols-3 text-sm">
          <div><p className="text-xs font-medium text-muted-foreground">Total do edital</p>
            <p className="text-foreground">{ficha.valor_total_reais != null ? brl(ficha.valor_total_reais) : ficha.valor_tipo === "por_agencia" ? "Definido por agência" : "Edital não informa valor"}</p>
            <p className="text-xs text-muted-foreground">{ficha.valor_total_reais == null ? "Sem valor: não entra em somas" : ficha.valor_confirmado_em ? "Confirmado pela curadoria" : "Não confirmado: fora das somas"}</p></div>
          <div><p className="text-xs font-medium text-muted-foreground">Por rodada</p>
            {rodadasDeInscricao(ficha.rodadas).some(r => r.valor_reais != null)
              ? <ul className="text-foreground">{rodadasDeInscricao(ficha.rodadas).map((r, i) => <li key={r.id}>Rodada {i + 1}: {r.valor_reais != null ? brl(r.valor_reais) : "não informado"}</li>)}</ul>
              : <p className="text-foreground">Não informado</p>}
            <p className="text-xs text-muted-foreground">Como declarado no edital; não é somado</p></div>
          <div><p className="text-xs font-medium text-muted-foreground">Por proposta</p>
            <p className="text-foreground">{porProposta?.valor ?? "Não informado"}</p>
            <p className="text-xs text-muted-foreground">Vem das propostas do coletor</p></div>
        </div>
        {ficha.recursos && <p className="text-sm text-muted-foreground">{ficha.recursos}</p>}
      </Secao>

      <Secao titulo="Cronograma, documentos e retificações">
        {ficha.propostas.filter(p => p.campo === "hora_limite_sugerida").map(p =>
          <Proposta key={p.id} ficha={ficha} p={p} onDecidir={(id, acao, valorEditado, rodadaId) => tentar(() => decidirProposta(ficha, id, { acao, valorEditado, rodadaId, curador: CURADORA_EXEMPLO }), "Decisão registrada")} />)}
        <Cronograma linhas={ficha.rodadas} agora={AGORA_EXEMPLO} curadoria />
        <ul className="space-y-1">{ficha.documentos.map(d => <li key={d.id} className="flex flex-wrap items-center gap-2 text-sm">
          <FileText className="h-4 w-4 text-muted-foreground" aria-hidden="true" /><span className="text-foreground">{d.rotulo}</span>
          <Badge variant="outline">{d.tipo.replace(/_/g, " ")}, versão {d.versao}</Badge>
        </li>)}</ul>
      </Secao>

      <Secao titulo="Histórico de decisões">
        {ficha.historico.length === 0
          ? <p className="text-sm text-muted-foreground">Nenhuma decisão registrada nesta prévia. Aceite, edite ou rejeite uma proposta para ver o registro.</p>
          : <ol className="space-y-2">{[...ficha.historico].reverse().map((h, i) => <li key={i} className="rounded-lg border border-border p-3 text-sm">
              <p className="font-medium text-foreground">{ROTULO_CAMPO[h.campo] ?? h.campo}: {h.acao}</p>
              <p className="text-muted-foreground">De "{rotuloValor(h.campo, h.anterior)}" para "{rotuloValor(h.campo, h.novo)}"</p>
              <p className="text-xs text-muted-foreground">Aprovado por {h.aprovado_por}. Executado por {h.executado_por}. {quando(h.quando)}</p>
            </li>)}</ol>}
      </Secao>
    </div>
  </div>;
}
