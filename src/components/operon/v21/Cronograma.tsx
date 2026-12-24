import { Badge } from "@/components/ui/badge";
import { apresentarPrazo, estadoDaRodada, montarCronograma, ROTULO_ETAPA, type LinhaRodada } from "@/lib/operon-v21";

const brl = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export function PrazoOficial({ linha, rotulo = "Prazo oficial" }: { linha: LinhaRodada; rotulo?: string }) {
  const p = apresentarPrazo(linha);
  return <div className="text-sm">
    <p className="text-foreground"><span className="font-medium">{rotulo}: </span>{p.data ?? "não divulgado"}{p.horario && `, ${p.horario.declarado}`}</p>
    {p.horario?.convertido && <p className="text-muted-foreground">Equivale a {p.horario.convertido}</p>}
    {p.aviso && p.data && <p className="text-xs text-muted-foreground">{p.aviso}</p>}
  </div>;
}

const TOM = { aberta: "default", futura: "outline", encerrada: "secondary", indefinida: "outline" } as const;

export default function Cronograma({ linhas, agora, curadoria = false }: { linhas: LinhaRodada[]; agora: number; curadoria?: boolean }) {
  const { rodadas, orfas } = montarCronograma(linhas);
  if (!rodadas.length) return <p className="text-sm text-muted-foreground">Prazo ainda não divulgado.</p>;
  return <ol className="space-y-3">
    {rodadas.map(({ rodada, etapas }, i) => {
      const s = estadoDaRodada(rodada, agora);
      return <li key={rodada.id} className="space-y-3 rounded-xl border border-border p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-semibold text-foreground">{rodadas.length > 1 ? `Rodada ${i + 1}` : "Rodada única"}</p>
          <Badge variant={TOM[s.estado]}>{s.texto}</Badge>
        </div>
        <PrazoOficial linha={rodada} rotulo="Submissão" />
        {rodada.valor_reais != null && <p className="text-sm text-muted-foreground">Valor desta rodada: {brl(rodada.valor_reais)} <span className="text-xs">(como declarado; fora das somas)</span></p>}
        {curadoria && <dl className="grid gap-x-4 gap-y-1 rounded-lg bg-muted p-2 text-xs text-muted-foreground sm:grid-cols-2">
          <div><dt className="inline font-medium">data_oficial: </dt><dd className="inline">{rodada.data_oficial ?? "vazio"}</dd></div>
          <div><dt className="inline font-medium">hora_declarada: </dt><dd className="inline">{rodada.hora_declarada ?? "vazio"}</dd></div>
          <div><dt className="inline font-medium">fuso_original: </dt><dd className="inline">{rodada.fuso_original ?? "vazio"}</dd></div>
          <div><dt className="inline font-medium">prazo_estado: </dt><dd className="inline">{rodada.prazo_estado ?? "vazio (rodada antiga)"}</dd></div>
          {rodada.observacao && <div className="sm:col-span-2"><dt className="inline font-medium">observação: </dt><dd className="inline">{rodada.observacao}</dd></div>}
        </dl>}
        {etapas.length > 0 && <ul className="space-y-2 border-l-2 border-border pl-3">
          {etapas.map(e => <li key={e.id}><PrazoOficial linha={e} rotulo={ROTULO_ETAPA[e.etapa ?? "submissao"]} /></li>)}
        </ul>}
      </li>;
    })}
    {curadoria && orfas.length > 0 && <li className="rounded-xl border border-destructive p-3 text-sm text-destructive">{orfas.length} etapa(s) sem rodada válida. Não foram anexadas a nenhuma rodada.</li>}
  </ol>;
}
