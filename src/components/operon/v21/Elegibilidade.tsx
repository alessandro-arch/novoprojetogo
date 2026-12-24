import { AlertCircle, Ban, Check, CircleHelp, ExternalLink, Hourglass, Landmark, Scale, ShieldAlert } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  evidenciasDivergentes, EXPLICACAO_ESTADO, linkEvidencia, matrizElegibilidade, problemaCombinacao, semValor, ROTULO_ESTADO, ROTULO_NATUREZA, ROTULO_PAPEL, ROTULO_TIPO,
  type DocumentoOficial, type Elegibilidade, type EstadoElegibilidade, type Evidencia,
} from "@/lib/operon-v21";

// Cada estado tem ícone, borda e fundo próprios: "não informa" e "análise pendente" nunca se parecem com "permitido".
const ESTILO: Record<EstadoElegibilidade, { Icone: typeof Check; classe: string; icone: string }> = {
  permitido: { Icone: Check, classe: "border-success/50 bg-success-light", icone: "text-success" },
  proibido: { Icone: Ban, classe: "border-destructive/50 bg-destructive/10", icone: "text-destructive" },
  condicionado: { Icone: AlertCircle, classe: "border-warning/60 bg-warning-light", icone: "text-warning-foreground" },
  nao_informado: { Icone: CircleHelp, classe: "border-border bg-muted", icone: "text-muted-foreground" },
  pendente_analise: { Icone: Hourglass, classe: "border-dashed border-muted-foreground/60 bg-background", icone: "text-muted-foreground" },
  conflito_documental: { Icone: Scale, classe: "border-2 border-destructive bg-background", icone: "text-destructive" },
  // nunca vermelho nem com o ícone de proibição: o edital não vedou, a lei é que não enquadra
  incompativel_juridicamente: { Icone: Landmark, classe: "border-2 border-dotted border-primary/60 bg-accent", icone: "text-primary" },
};

export const EstadoBadge = ({ estado }: { estado: EstadoElegibilidade }) => {
  const { Icone, classe, icone } = ESTILO[estado];
  return <Badge variant="outline" className={cn("gap-1 text-foreground", classe)}><Icone className={cn("h-3 w-3 shrink-0", icone)} aria-hidden="true" />{ROTULO_ESTADO[estado]}</Badge>;
};

export function EvidenciaItem({ e, documentos }: { e: Evidencia; documentos: DocumentoOficial[] }) {
  const doc = documentos.find(d => d.id === e.documento_id);
  const link = linkEvidencia(e, documentos);
  const origem = [doc?.rotulo ?? "Documento oficial", e.versao && `versão ${e.versao}`, e.item && `item ${e.item}`, e.pagina && `página ${e.pagina}`].filter(Boolean).join(", ");
  return <figure className="space-y-1.5 rounded-lg border border-border bg-card p-3">
    <figcaption className="text-xs font-medium text-foreground">{origem}</figcaption>
    <blockquote className="border-l-2 border-border pl-2 text-sm text-muted-foreground break-words">{e.trecho}</blockquote>
    {link && <Button asChild variant="link" size="sm" className="h-auto p-0 text-xs">
      <a href={link} target="_blank" rel="noopener noreferrer">Abrir o documento oficial neste ponto <ExternalLink className="ml-1 h-3 w-3" aria-hidden="true" /></a>
    </Button>}
  </figure>;
}

function LinhaNatureza({ l, documentos, curadoria, onConfirmar }: { l: Elegibilidade; documentos: DocumentoOficial[]; curadoria: boolean; onConfirmar?: (id: string) => void }) {
  const divergentes = evidenciasDivergentes(l);
  const conflito = l.estado === "conflito_documental";
  const problema = problemaCombinacao(l.tipo_participante, l.natureza);
  // Combinação que a lei não admite: nunca aparece como categoria válida nem como "proibido pelo edital".
  if (problema?.codigo === "combinacao_invalida") return <div className="space-y-3 rounded-xl border-2 border-dashed border-destructive p-3 sm:col-span-2 lg:col-span-3" role="alert">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <p className="text-sm font-semibold text-foreground">Registro a reclassificar</p>
      <Badge variant="outline" className="gap-1 border-destructive text-foreground"><ShieldAlert className="h-3 w-3 text-destructive" aria-hidden="true" />Combinação inválida</Badge>
    </div>
    <p className="text-sm text-foreground">{problema.texto}</p>
    {l.evidencias.length > 0 && <div className="space-y-2">
      <p className="text-xs font-medium text-muted-foreground">Evidência original, mantida para revisão humana</p>
      {l.evidencias.map(e => <EvidenciaItem key={e.id} e={e} documentos={documentos} />)}
    </div>}
  </div>;
  return <div className={cn("space-y-3 rounded-xl border border-border p-3", conflito && "sm:col-span-2 lg:col-span-3")}>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <p className="text-sm font-semibold text-foreground">{ROTULO_NATUREZA[l.natureza]}</p>
      <EstadoBadge estado={l.estado} />
    </div>
    {curadoria && problema && <p className="flex gap-2 rounded-lg border border-warning/60 bg-warning-light p-2 text-sm text-foreground">
      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" /><span>{problema.texto}{problema.codigo === "natureza_desconhecida" && " Se a nomenclatura do documento for ambígua ou estrangeira, o trecho original abaixo fica mantido para essa revisão."}</span></p>}
    {(l.condicao || l.territorio) && <dl className="space-y-1 text-sm">
      {l.condicao && <div><dt className="inline font-medium text-foreground">Condição: </dt><dd className="inline text-muted-foreground">{l.condicao}</dd></div>}
      {l.territorio && <div><dt className="inline font-medium text-foreground">Exigência territorial: </dt><dd className="inline text-muted-foreground">{l.territorio === "sem_exigencia" ? "nenhuma" : l.territorio === "BR" ? "sede no Brasil" : l.territorio}</dd></div>}
    </dl>}
    {EXPLICACAO_ESTADO[l.estado] && <p className="text-sm text-muted-foreground">{EXPLICACAO_ESTADO[l.estado]}</p>}
    {l.estado === "nao_informado" && <p className="text-sm text-muted-foreground">Os documentos foram lidos e não tratam deste ponto. Isso não é uma autorização.</p>}
    {l.estado === "pendente_analise" && <p className="text-sm text-muted-foreground">Os documentos ainda não foram processados. Nada pode ser concluído.</p>}
    {conflito
      ? <div className="space-y-2">
          <p className="text-sm font-medium text-destructive">Trechos oficiais divergentes. Não classificar como permitido nem como proibido até o esclarecimento.</p>
          <div className="grid gap-2 md:grid-cols-2">{divergentes.map(e => <EvidenciaItem key={e.id} e={e} documentos={documentos} />)}</div>
        </div>
      : l.evidencias.length > 0 && <div className="space-y-2">{l.evidencias.map(e => <EvidenciaItem key={e.id} e={e} documentos={documentos} />)}</div>}
    {curadoria && <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-2">
      {l.status === "confirmado"
        ? <p className="text-xs text-muted-foreground">Confirmado por {l.confirmado_por}</p>
        : <><Badge variant="outline" className="border-dashed">Proposta do coletor, não revisada</Badge>
            {onConfirmar && <Button size="sm" variant="outline" disabled={conflito || problema?.codigo === "natureza_desconhecida"} onClick={() => onConfirmar(l.id)}>{conflito ? "Aguardando esclarecimento" : problema?.codigo === "natureza_desconhecida" ? "Defina a natureza para confirmar" : "Confirmar classificação"}</Button>}</>}
    </div>}
  </div>;
}

export default function MatrizElegibilidade({ linhas, documentos, curadoria = false, onConfirmar }: {
  linhas: Elegibilidade[]; documentos: DocumentoOficial[]; curadoria?: boolean; onConfirmar?: (id: string) => void;
}) {
  const grupos = matrizElegibilidade(curadoria ? linhas : linhas.filter(l => l.status === "confirmado" && !semValor(l)));
  if (!grupos.length) return <p className="text-sm text-muted-foreground">Sem classificação de elegibilidade {curadoria ? "registrada" : "confirmada pela curadoria"}. A ausência de informação não significa que a participação é permitida.</p>;
  return <div className="space-y-5">{grupos.map(g => <section key={`${g.tipo}-${g.papel}`} className="space-y-2">
    <h4 className="text-sm font-semibold text-foreground">{ROTULO_TIPO[g.tipo]} <span className="font-normal text-muted-foreground">como {ROTULO_PAPEL[g.papel].toLowerCase()}</span></h4>
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{g.linhas.map(l => <LinhaNatureza key={l.id} l={l} documentos={documentos} curadoria={curadoria} onConfirmar={onConfirmar} />)}</div>
  </section>)}</div>;
}
