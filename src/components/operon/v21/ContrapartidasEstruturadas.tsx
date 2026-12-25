import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { ROTULO_PAPEL, ROTULO_TIPO } from "@/lib/operon-v21";
import type { LinhaExtracaoElegibilidade } from "@/lib/operon-propostas-elegibilidade";
import { decidirContrapartida, documentoDaEvidencia, evidenciasDaContrapartida, limitesPendentes, linkDaEvidencia, objeto, separarContrapartidas, textoEstruturado, type DadosContrapartida, type DecisaoContrapartida, type PropostaContrapartida } from "@/lib/operon-contrapartidas";

const CAMPOS = { exigencia: "Exigência", modalidade: "Modalidade", responsavel_pelo_aporte: "Responsável pelo aporte", percentual: "Percentual da contrapartida", valor_minimo: "Valor mínimo", base_de_calculo: "Base de cálculo", faixas_de_faturamento: "Faixas de faturamento", excecoes: "Exceções" };
const ROTULOS: Record<string, string> = { obrigatoria: "Obrigatória", dispensada: "Dispensada", facultativa: "Facultativa", nao_confirmada: "Não confirmada", nao_informado: "Não confirmado (vocabulário recebido do Hermes)", financeira: "Financeira", economica: "Econômica", ambas: "Financeira e econômica" };
function Evidencia({ p, e }: { p: PropostaContrapartida; e: DadosContrapartida }) {
  const d = documentoDaEvidencia(p, e), url = d?.url ?? linkDaEvidencia(e);
  return <figure className="space-y-1 rounded-lg border border-border p-3 text-sm">
    <figcaption className="font-medium">{d?.legenda ?? textoEstruturado(e.documento)}{(d?.versao ?? e.versao) != null && `, versão ${d?.versao ?? e.versao}`}</figcaption>
    <blockquote className="border-l-2 border-border pl-2 break-words">{textoEstruturado(e.trecho)}</blockquote>
    <p className="text-muted-foreground">Seção/item: {textoEstruturado(e.item)}. {e.pagina == null ? `Página não informada${d?.formato === "odt" ? ": ODT sem paginação estável" : ""}.` : `Página ${e.pagina}.`}</p>
    {e.motivo_lacuna_item != null && <p className="text-muted-foreground">{textoEstruturado(e.motivo_lacuna_item)}</p>}
    {d ? <p className="break-all text-xs text-muted-foreground">Documento vinculado: {d.id}</p> : <p className="text-destructive">Documento ainda não vinculado a um registro deste edital.</p>}
    {url && <a className="text-primary underline break-words" href={url} target="_blank" rel="noopener noreferrer">Abrir documento oficial</a>}
  </figure>;
}
function Cartao({ p, curador }: { p: PropostaContrapartida; curador: string }) {
  const { toast } = useToast();
  const [decisao, setDecisao] = useState<DecisaoContrapartida | null>(null);
  const [corrigindo, setCorrigindo] = useState(false), [conferido, setConferido] = useState(false);
  const [correcao, setCorrecao] = useState<DadosContrapartida>(() => ({ ...p.dados }));
  const dados = decisao?.dados ?? p.dados;
  const evidencias = evidenciasDaContrapartida(dados.evidencias), limitesEvidencia = evidenciasDaContrapartida(dados.limites_evidencia);
  const participantes = Array.isArray(dados.participantes_aplicaveis) ? dados.participantes_aplicaveis.map(objeto).filter(Boolean) : [];
  const decidir = (acao: "aprovar" | "corrigir" | "rejeitar") => {
    try { setDecisao(decidirContrapartida(p, acao, curador, conferido, correcao)); setCorrigindo(false); toast({ title: "Contrapartida revisada nesta prévia", description: "Decisão independente da elegibilidade. Nada foi gravado ou publicado; lacunas permanecem." }); }
    catch (e) { toast({ title: "Não foi possível aprovar", description: (e as Error).message, variant: "destructive" }); }
  };
  return <article aria-label="Proposta de contrapartida vigente" className="space-y-3 rounded-xl border border-border p-3 min-w-0 break-words">
    <Badge variant="outline">{decisao ? decisao.status === "descartado" ? "Contrapartida rejeitada nesta prévia" : decisao.status === "editado" ? "Contrapartida corrigida nesta prévia" : "Contrapartida aprovada nesta prévia" : "Contrapartida proposta, não revisada"}</Badge>
    <dl className="grid gap-3 text-sm sm:grid-cols-2">{Object.entries(CAMPOS).map(([key, label]) => <div key={key}><dt className="font-medium">{label}</dt><dd className="text-muted-foreground">{ROTULOS[String(dados[key])] ?? (key === "percentual" && typeof dados[key] === "number" ? `${dados[key]}%` : key === "valor_minimo" && typeof dados[key] === "number" ? (dados[key] as number).toLocaleString("pt-BR", { style: "currency", currency: "BRL" }) : textoEstruturado(dados[key]))}</dd></div>)}</dl>
    <div className="space-y-1 text-sm"><p className="font-medium">Participantes aos quais a regra se aplica</p>
      {participantes.length ? <ul>{participantes.map((t, i) => <li key={i}>{ROTULO_TIPO[String(t!.tipo_participante)] ?? textoEstruturado(t!.tipo_participante)} como {ROTULO_PAPEL[String(t!.papel)]?.toLowerCase() ?? textoEstruturado(t!.papel)}{t!.natureza != null && `; natureza: ${textoEstruturado(t!.natureza)}`}{t!.condicao != null && `; condição: ${textoEstruturado(t!.condicao)}`}</li>)}</ul> : <p>Escopo não confirmado. Não se presume que a regra vale para todos os participantes.</p>}
      <p className="text-muted-foreground">Esta regra não é estendida aos demais participantes do edital.</p>
      {dados.condicoes_gerais != null && <p>Condições gerais: {textoEstruturado(dados.condicoes_gerais)}</p>}
    </div>
    <section aria-label="Evidências da contrapartida" className="space-y-2"><h4 className="text-sm font-semibold">Evidências da exigência</h4>{evidencias.map((e, i) => <Evidencia key={i} p={p} e={e} />)}</section>
    <section aria-label="Limites da contrapartida" className="space-y-2 text-sm"><h4 className="font-semibold">Limites e capacidade financeira</h4>
      <p className="rounded-lg border border-dashed border-border p-2">{limitesPendentes({ ...p, dados }) ? "Limites ainda não comprovados: falta evidência específica." : "Evidência parcial dos limites: confira cada limite e suas condições no documento. O trecho não comprova automaticamente todos os limites listados."}</p>
      <p>Percentuais de capacidade financeira não são percentuais da contrapartida nem recursos destinados às ICTs.</p>
      <p className="text-muted-foreground">Limites propostos, a conferir: {textoEstruturado(dados.limites)}</p>
      {limitesEvidencia.map((e, i) => <Evidencia key={i} p={p} e={e} />)}
    </section>
    {(dados.motivo_lacuna != null || dados.motivo_lacuna_limites != null) && <div role="note" className="space-y-1 rounded-lg bg-muted p-3 text-sm">
      <p className="font-medium">Pendências preservadas, mesmo após a revisão</p>
      {dados.motivo_lacuna != null && <p>Motivo da lacuna: {textoEstruturado(dados.motivo_lacuna)}</p>}
      {dados.motivo_lacuna_limites != null && <p>Motivo da lacuna dos limites: {textoEstruturado(dados.motivo_lacuna_limites)}</p>}
    </div>}
    {decisao ? <Button variant="ghost" size="sm" onClick={() => { setDecisao(null); setConferido(false); }}>Desfazer revisão da contrapartida</Button> : <div className="space-y-3 border-t border-border pt-3">
      {corrigindo && <div className="space-y-3"><p className="text-sm font-medium">Corrigir contrapartida nesta prévia</p>{Object.entries(CAMPOS).map(([key, label]) => {
        const id = `cp-${p.linha.id}-${key}`;
        if (key === "faixas_de_faturamento" || key === "excecoes") return null;
        return <div key={key}><Label htmlFor={id}>{label}{key === "exigencia" ? " (obrigatoria, dispensada, facultativa ou nao_confirmada)" : ""}</Label><Input id={id} type={key === "percentual" || key === "valor_minimo" ? "number" : "text"} min={0} step="any" value={correcao[key] == null ? "" : String(correcao[key])} onChange={e => setCorrecao(a => ({ ...a, [key]: e.target.value === "" ? null : key === "percentual" || key === "valor_minimo" ? Number(e.target.value) : e.target.value }))} /></div>;
      })}<Label htmlFor={`cp-nota-${p.linha.id}`}>Nota da revisão (não elimina as pendências originais)</Label><Textarea id={`cp-nota-${p.linha.id}`} value={String(correcao.nota_curadoria ?? "")} onChange={e => setCorrecao(a => ({ ...a, nota_curadoria: e.target.value }))} /><p className="text-xs text-muted-foreground">Campo numérico vazio permanece desconhecido, nunca vira zero. Evidências e escopos originais são preservados.</p></div>}
      <div className="flex items-start gap-2"><Checkbox id={`cp-conferi-${p.linha.id}`} checked={conferido} onCheckedChange={v => setConferido(v === true)} /><Label className="font-normal leading-snug" htmlFor={`cp-conferi-${p.linha.id}`}>Conferi os documentos, o escopo da regra e as pendências desta contrapartida. A revisão não confirma valores desconhecidos.</Label></div>
      <div className="flex flex-wrap gap-2"><Button size="sm" disabled={!conferido} onClick={() => decidir(corrigindo ? "corrigir" : "aprovar")}>{corrigindo ? "Aprovar contrapartida corrigida" : "Aprovar contrapartida"}</Button><Button size="sm" variant="outline" onClick={() => setCorrigindo(v => !v)}>{corrigindo ? "Cancelar correção da contrapartida" : "Corrigir contrapartida"}</Button><Button size="sm" variant="ghost" onClick={() => decidir("rejeitar")}>Rejeitar contrapartida</Button></div>
    </div>}
  </article>;
}
export default function ContrapartidasEstruturadas({ linhas, curador }: { linhas: LinhaExtracaoElegibilidade[]; curador: string }) {
  const { vigentes, historico, erros } = separarContrapartidas(linhas);
  return <div className="space-y-3">
    <p className="text-sm text-muted-foreground">{vigentes.length} proposta(s) vigente(s). Revisão independente da elegibilidade, somente nesta tela. O campo legado contrapartida não é alterado.</p>
    {vigentes.map(p => <Cartao key={p.linha.id} p={p} curador={curador} />)}
    {!vigentes.length && <p className="text-sm text-muted-foreground">Nenhuma contrapartida estruturada vigente registrada. Isso não significa dispensa.</p>}
    {erros.map(e => <p key={e} role="alert" className="text-sm text-destructive">{e}</p>)}
    {historico.length > 0 && <details className="rounded-lg border border-border p-3 text-sm"><summary className="cursor-pointer font-medium">Histórico de contrapartidas superadas ({historico.length})</summary><div className="mt-3 space-y-3">{historico.map(p => <div key={p.linha.id} className="space-y-1 break-words"><Badge variant="secondary">Superada, somente histórico</Badge><p>Proposta: {p.linha.id}</p><p>Sucessora: {textoEstruturado(p.dados.sucessora_id)}</p><p>Superada em: {textoEstruturado(p.dados.superado_em)}</p><p>{textoEstruturado(p.dados.motivo_superacao)}</p><pre className="max-h-64 overflow-auto whitespace-pre-wrap break-all bg-muted p-2 text-xs">{JSON.stringify(p.dados, null, 2)}</pre></div>)}</div></details>}
  </div>;
}
