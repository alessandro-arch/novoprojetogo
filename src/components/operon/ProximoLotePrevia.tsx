import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, ExternalLink, ShieldCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import FonteBadge from "@/components/operon/FonteBadge";
import { oe, semNumero, StatusCuradoriaBadge, type EditalRow } from "@/pages/editais/CuradoriaPage";
import type { LinhaFicha } from "@/lib/operon-ficha-propostas";
import { acompanhamentoConfirmado } from "@/lib/operon-curadoria-state";
import {
  alteracoesPrevistas, avaliarItem, DOSSIE, EXCECOES_REGISTRADAS, montarProximoLote, ROTULO_TRILHA, rotuloSituacao, simularAceite,
  type CienciasLote, type DecisoesLote, type DocLote, type Evidencia, type ItemProximo, type PontoVivo, type PropostaLegivel, type RodadaLote, type Trilha,
} from "@/lib/operon-proximo-lote";

const IDS = DOSSIE.map(d => d.id).sort();
const ESTADO: Record<string, string> = { encerrada: "Encerrada", aberta: "Em andamento", futura: "Ainda não aberta", sem_data: "Sem data" };
const dataHora = (v: string | null) => v ? new Date(v).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "data não registrada";

const Texto = ({ children }: { children: string }) => <p className="whitespace-pre-line break-words text-sm text-foreground">{children}</p>;
const Evidencias = ({ itens }: { itens: Evidencia[] }) => !itens.length ? null : (
  <details className="text-sm text-foreground">
    <summary className="min-h-11 cursor-pointer py-2 text-primary underline">Evidências no documento oficial ({itens.length})</summary>
    <ul className="space-y-2">
      {itens.map((e, i) => (
        <li key={i} className="space-y-1 rounded-lg border border-border p-2">
          <p className="text-xs font-medium text-muted-foreground">{e.fonte}, {e.local}</p>
          <blockquote className="break-words border-l-2 border-border pl-2 text-sm">“{e.trecho}”</blockquote>
          <a href={e.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 break-all text-sm font-medium text-primary underline-offset-4 hover:underline">Abrir documento<ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" /></a>
        </li>
      ))}
    </ul>
  </details>
);
const Proposta = ({ p, exibicao }: { p: PropostaLegivel | null; exibicao: string | null }) => !p ? <p className="text-sm text-muted-foreground">Sem proposta vigente do Hermes para este campo.</p> : (
  <div className="space-y-2">
    <p className="text-xs text-muted-foreground">Proposta de {dataHora(p.criadaEm)}, aguardando revisão. Não está aprovada.</p>
    {exibicao ? <Texto>{exibicao}</Texto> : <p className="text-sm text-muted-foreground">A proposta não traz texto.</p>}
    {p.complemento && <p className="break-words text-sm text-muted-foreground">{p.complemento}</p>}
    {p.participantes.length > 0 && (
      <div className="space-y-1">
        <p className="text-xs font-medium text-muted-foreground">Participantes e papéis registrados na mesma proposta</p>
        <ul className="space-y-1.5">
          {p.participantes.map((x, i) => (
            <li key={i} className="rounded-lg border border-border p-2 text-sm text-foreground">
              <div className="flex flex-wrap items-center gap-1.5"><span className="font-medium">{x.titulo}</span><Badge variant={x.restritivo ? "destructive" : "outline"}>{x.estado}</Badge>{x.forma && <Badge variant="outline">{x.forma}</Badge>}</div>
              {x.descricao && <p className="break-words">{x.descricao}</p>}
              {x.condicao && <p className="break-words text-muted-foreground">Condição: {x.condicao}</p>}
            </li>
          ))}
        </ul>
      </div>
    )}
    {p.observacao && <p className="break-words text-sm text-muted-foreground"><span className="font-medium">Observação do Hermes:</span> {p.observacao}</p>}
    {p.anterior && <details className="text-sm text-foreground"><summary className="min-h-11 cursor-pointer py-2 text-primary underline">Texto anterior preservado na proposta</summary><Texto>{p.anterior}</Texto></details>}
    {p.evidencia && <p className="break-words text-xs text-muted-foreground">Trecho de origem: “{p.evidencia}”</p>}
  </div>
);

const ProximoLotePrevia = ({ editais, linhasPorEdital, onAbrir }: { editais: EditalRow[]; linhasPorEdital: Record<string, LinhaFicha[]>; onAbrir: (id: string) => void }) => {
  const [decisoes, setDecisoes] = useState<DecisoesLote>({});
  const [ciencias, setCiencias] = useState<CienciasLote>({});
  const [marcados, setMarcados] = useState<string[]>([]);
  // Leituras de apoio: observações das rodadas (horário declarado, etapas restritas) e documentos cadastrados.
  const rodQ = useQuery({
    queryKey: ["oe-proximo-lote-rodadas", IDS.join(",")],
    queryFn: async () => { const { data, error } = await oe.from("oe_rodada").select("id, edital_id, ordem, abertura, prazo_fim, resultado_em, observacao, texto_original").in("edital_id", IDS).limit(1000); if (error) throw error; return data as RodadaLote[]; },
  });
  const docQ = useQuery({
    queryKey: ["oe-proximo-lote-docs", IDS.join(",")],
    queryFn: async () => { const { data, error } = await oe.from("oe_documento").select("id, edital_id, rotulo, url").in("edital_id", IDS).limit(1000); if (error) throw error; return data as DocLote[]; },
  });
  const lote = useMemo(() => montarProximoLote(editais, linhasPorEdital, rodQ.data ?? [], docQ.data ?? []), [editais, linhasPorEdital, rodQ.data, docQ.data]);
  const sim = useMemo(() => simularAceite(lote, decisoes, ciencias), [lote, decisoes, ciencias]);
  const decidir = (id: string, chave: string, valor: string) => setDecisoes(d => ({ ...d, [id]: { ...d[id], [chave]: valor } }));
  const ciente = (id: string, chave: string, v: boolean) => setCiencias(c => ({ ...c, [id]: v ? [...new Set([...(c[id] ?? []), chave])] : (c[id] ?? []).filter(k => k !== chave) }));
  const daTrilha = (t: Trilha) => lote.itens.filter(i => i.trilha === t);
  const acompanhamento = daTrilha("acompanhamento"), selecionaveis = acompanhamento.filter(i => !i.excluido && !i.bloqueios.length);
  const selecionados = selecionaveis.filter(i => marcados.includes(i.dossie.id));
  const cincoConfap = editais.filter(acompanhamentoConfirmado);
  const arquivado107 = EXCECOES_REGISTRADAS.length > 0
    ? editais.find(e => e.id === EXCECOES_REGISTRADAS[0].id)
    : undefined;

  const ponto = (i: ItemProximo, p: PontoVivo) => {
    const id = i.dossie.id, escolha = decisoes[id]?.[p.chave] ?? "", travado = !!i.excluido || (p.chave === "retirada" && i.bloqueios.length > 0);
    const comparar = !!p.campo;
    const corpo = (
      <div className="space-y-3">
        {comparar && (
          <div className="grid gap-3 md:grid-cols-2">
            <div className="min-w-0 space-y-1 rounded-lg border border-border p-3"><p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Na ficha hoje</p><Texto>{p.atual}</Texto></div>
            <div className="min-w-0 space-y-1 rounded-lg border border-border p-3"><p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Proposta do Hermes</p><Proposta p={p.hermes} exibicao={p.hermesExibicao} /></div>
          </div>
        )}
        {p.nota && <p className="break-words text-sm text-muted-foreground">{p.nota}</p>}
        {p.conflitos.length > 0 && (
          <div className="space-y-2 rounded-lg border border-warning/40 bg-warning-light p-3">
            <p className="text-sm font-medium text-foreground">{p.conflitos.length === 1 ? "Divergência a decidir" : "Divergências a decidir"}</p>
            {p.conflitos.map((c, k) => <p key={k} className="flex gap-2 text-sm text-foreground"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden="true" /><span className="min-w-0 break-words">{c}</span></p>)}
          </div>
        )}
        {p.corrigida && (
          <div className="space-y-1 rounded-lg border border-border bg-muted p-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Redação corrigida proposta, não gravada</p>
            <Texto>{p.corrigida}</Texto>
          </div>
        )}
        <Evidencias itens={p.evidencias} />
        <RadioGroup value={escolha} onValueChange={(v) => decidir(id, p.chave, v)} aria-label={`Decisão: ${p.rotulo}`} className="gap-2" disabled={travado}>
          {p.opcoes.map(o => (
            <div key={o.valor} className="flex min-h-11 items-start gap-2 py-1">
              <RadioGroupItem value={o.valor} id={`${id}-${p.chave}-${o.valor}`} disabled={travado || !!o.indisponivel} className="mt-0.5" />
              <Label htmlFor={`${id}-${p.chave}-${o.valor}`} className={`space-y-0.5 font-normal ${o.indisponivel ? "text-muted-foreground" : ""}`}>
                <span className="block text-sm font-medium">{o.rotulo}</span>
                {(o.indisponivel ?? o.explicacao) && <span className="block text-sm text-muted-foreground">{o.indisponivel ? `Indisponível: ${o.indisponivel}` : o.explicacao}</span>}
              </Label>
            </div>
          ))}
        </RadioGroup>
      </div>
    );
    const estado = escolha ? (p.opcoes.find(o => o.valor === escolha)?.adia ? "Deixado pendente" : "Decidido nesta tela") : p.conflitos.length ? "Exceção: exige decisão" : "Sem divergência: aguarda decisão";
    return (
      <section key={p.chave} data-testid={`ponto-${id}-${p.chave}`} className="space-y-2 rounded-xl border border-border p-3">
        <div className="flex flex-wrap items-center gap-2">
          <h4 className="text-sm font-semibold text-foreground">{p.rotulo}</h4>
          <Badge variant={escolha ? "default" : p.conflitos.length ? "destructive" : "outline"}>{estado}</Badge>
        </div>
        {/* Revisão por exceção: o que tem divergência abre; o que não tem fica recolhido, com a decisão sempre visível. */}
        {p.conflitos.length || !comparar ? corpo : <details className="text-sm"><summary className="min-h-11 cursor-pointer py-2 text-primary underline">Ver ficha, proposta e opções</summary>{corpo}</details>}
      </section>
    );
  };

  const cartao = (i: ItemProximo) => {
    const e = i.edital, id = i.dossie.id, av = avaliarItem(i, decisoes, ciencias), prev = alteracoesPrevistas(i, decisoes);
    const textos = i.pontos.filter(p => p.corrigida);
    return (
      <article key={id} data-testid={`proximo-${id}`} className="space-y-3 rounded-xl border border-border bg-card p-3">
        <div className="flex gap-3">
          {i.trilha === "acompanhamento" && <Checkbox className="mt-1 h-5 w-5" checked={marcados.includes(id)} disabled={!!i.excluido || i.bloqueios.length > 0} aria-label={`Selecionar ${i.dossie.apelido}`}
            onCheckedChange={(c) => setMarcados(m => c === true ? [...new Set([...m, id])] : m.filter(x => x !== id))} />}
          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex flex-wrap items-center gap-1.5">
              {e && <FonteBadge slug={e.oe_fonte?.slug} nome={e.oe_fonte?.nome} />}
              {e && (semNumero(e.numero) ? <Badge variant="outline">Sem número</Badge> : <span className="text-xs text-muted-foreground">Nº {e.numero}</span>)}
              {e && <StatusCuradoriaBadge status={e.status_curadoria} />}
              <Badge variant="secondary">{ROTULO_TRILHA[i.trilha]}</Badge>
              <Badge variant="outline">{rotuloSituacao(i)}</Badge>
              <Badge data-testid={`destino-${id}`} variant={av.destino === "fila" || av.destino === "fora" ? "outline" : "default"}>
                {{ publicaria: "Simulação: seria publicado", acompanharia: "Simulação: iria para o acompanhamento", ajustaria: "Simulação: texto seria ajustado", fila: "Simulação: continua na fila", fora: "Fora do lote" }[av.destino]}
              </Badge>
            </div>
            <h3 className="break-words text-sm font-semibold text-foreground">{i.dossie.apelido}</h3>
            {e && <p className="break-words text-xs text-muted-foreground">{e.titulo}</p>}
            <div className="flex flex-wrap gap-x-4 gap-y-1">
              {e && !i.excluido && <Button variant="link" size="sm" className="h-auto p-0" onClick={() => onAbrir(id)}>Abrir ficha individual</Button>}
              {e?.url_oficial && <a href={e.url_oficial} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-sm font-medium text-primary underline-offset-4 hover:underline">Página oficial<ExternalLink className="h-3 w-3" aria-hidden="true" /></a>}
            </div>
          </div>
        </div>
        {i.excluido && <p className="rounded-lg border border-border bg-muted p-3 text-sm text-foreground">{i.excluido}</p>}
        {i.bloqueios.map((b, k) => <p key={k} className="flex gap-2 rounded-lg border border-warning/40 bg-warning-light p-3 text-sm text-foreground"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden="true" /><span className="min-w-0 break-words">{b}</span></p>)}

        <div data-testid={`cronograma-${id}`} className="space-y-1.5">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Cronograma e histórico preservados</p>
          {i.cronograma.length === 0 ? <p className="text-sm text-muted-foreground">Sem rodada registrada na ficha. Nenhuma data é presumida.</p> : (
            <ul className="space-y-1.5">
              {i.cronograma.map(r => (
                <li key={r.ordem} className="rounded-lg border border-border p-2 text-sm text-foreground">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-medium">Rodada {r.ordem}: {r.inicio ? `de ${r.inicio} ` : ""}{r.fim ? `até ${r.fim}` : "prazo não registrado"}{r.fim ? (r.hora ? `, ${r.hora}` : ", horário não declarado na fonte") : ""}</span>
                    <Badge variant={r.estado === "aberta" ? "default" : "outline"}>{ESTADO[r.estado]}</Badge>
                  </div>
                  {r.observacao && <p className="break-words text-muted-foreground">{r.observacao}</p>}
                </li>
              ))}
            </ul>
          )}
          {i.dossie.notas.map((n, k) => <p key={k} className="break-words text-sm text-muted-foreground">{n}</p>)}
        </div>

        {textos.length > 1 && !i.excluido && (
          <Button variant="outline" size="sm" onClick={() => setDecisoes(d => ({ ...d, [id]: { ...d[id], ...Object.fromEntries(textos.map(p => [p.chave, "corrigida"])) } }))}>
            Usar as {textos.length} redações corrigidas deste edital
          </Button>
        )}
        {i.pontos.map(p => ponto(i, p))}

        {i.excecoes.length > 0 && (
          <div className="space-y-2 rounded-lg border border-warning/40 bg-warning-light p-3">
            <p className="text-sm font-medium text-foreground">{i.excecoes.length === 1 ? "Exceção registrada" : "Exceções registradas"}</p>
            {i.excecoes.map(x => (
              <div key={x.chave} className="space-y-1">
                <p className="break-words text-sm text-foreground">{x.texto}</p>
                <Evidencias itens={x.evidencias ?? []} />
                <div className="flex min-h-11 items-center gap-2">
                  <Checkbox id={`ciente-${id}-${x.chave}`} disabled={!!i.excluido} checked={(ciencias[id] ?? []).includes(x.chave)} onCheckedChange={(c) => ciente(id, x.chave, c === true)} />
                  <Label htmlFor={`ciente-${id}-${x.chave}`} className="text-sm">Estou ciente desta exceção</Label>
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="space-y-1 rounded-lg border border-border p-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Valores, independentes do lote</p>
          <p className="break-words text-sm text-foreground">{i.dossie.valores}</p>
        </div>

        <div data-testid={`previsto-${id}`} className="space-y-1 rounded-lg border border-border bg-muted p-3 text-sm text-foreground">
          <p className="font-medium">O que um aceite futuro mudaria (nada foi gravado)</p>
          {i.trilha === "acompanhamento" ? <p>Nenhum campo da ficha, rodada, documento ou coletor muda. O registro continua como rascunho e sai apenas da fila de novas inscrições. Registrar essa retirada de forma permanente depende de autorização específica.</p>
            : i.trilha === "planejamento" ? <p>Nada: a chamada fica em planejamento. As redações escolhidas aqui ficam prontas para quando a publicação for possível.</p>
            : prev.length === 0 ? <p>Nenhuma alteração escolhida até aqui.</p>
            : <ul className="list-disc space-y-1 pl-5">{prev.map((a, k) => <li key={k} className="break-words"><span className="font-medium">{a.campo}:</span> {a.para.length > 160 ? `${a.para.slice(0, 160).trimEnd()}…` : a.para}</li>)}</ul>}
          {i.trilha === "publicacao" && <p className="text-muted-foreground">Situação passaria a publicado. Valor, datas de rodada e classificações por papel não entram.</p>}
          {av.faltas.length > 0 && !i.excluido && <p className="text-muted-foreground">Para sair da fila falta: {av.faltas.join(" ")}</p>}
        </div>
      </article>
    );
  };

  const grupo = (titulo: string, descricao: string, itens: ItemProximo[], extra?: JSX.Element) => itens.length === 0 ? null : (
    <section className="space-y-3">
      <div><h3 className="text-base font-semibold font-heading text-foreground">{titulo} ({itens.length})</h3><p className="text-sm text-muted-foreground">{descricao}</p></div>
      {extra}
      <div className="space-y-3">{itens.map(cartao)}</div>
    </section>
  );

  return (
    <div data-testid="proximo-lote" className="space-y-5">
      <div role="note" className="flex gap-2 rounded-lg border border-border bg-muted p-3 text-sm text-foreground">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
        <p>Prévia isolada: esta aba não grava, não publica, não arquiva e não envia avisos. As decisões valem só nesta tela e somem ao recarregar. As propostas do Hermes aparecem como estão, sem aprovação.</p>
      </div>
      {(rodQ.isError || docQ.isError) && <p className="text-sm text-destructive">Não foi possível ler as rodadas ou os documentos: {((rodQ.error ?? docQ.error) as Error).message}</p>}

      <div data-testid="simulacao" className="space-y-1 rounded-xl border border-border p-3 text-sm text-foreground">
        <p className="font-medium">Banco de dados agora (leitura): <span data-testid="fila-real">{sim.filaAtual}</span> pendências operacionais na fila. Este número não muda nesta prévia.</p>
        <p>Simulação após um aceite futuro, com as decisões desta tela: <span data-testid="fila-simulada" className="font-semibold">{sim.filaSimulada}</span> na fila. {sim.publicariam} {sim.publicariam === 1 ? "seria publicado" : "seriam publicados"}, {sim.acompanhariam} {sim.acompanhariam === 1 ? "iria" : "iriam"} para o acompanhamento de resultados e {sim.ajustariam} {sim.ajustariam === 1 ? "texto seria ajustado" : "textos seriam ajustados"}.</p>
        <p className="text-muted-foreground">Com tudo decidido, a fila chegaria a {sim.filaMinima}. Seriam {sim.filaMinima - daTrilha("planejamento").length} se a chamada anunciada também pudesse ser publicada.</p>
      </div>

      {grupo("Candidatos de publicação", "Cada divergência entre a ficha, a proposta do Hermes e o documento oficial pede uma decisão sua. Nenhuma redação é aceita sozinha.", daTrilha("publicacao"))}
      {grupo("Planejamento", "Inscrições ainda não abertas: a chamada não é tratada como aberta.", daTrilha("planejamento"))}
      {grupo("Retirada das novas inscrições", "Prazos de inscrição vencidos e validados nas rodadas. As chamadas continuam como rascunho, no acompanhamento de resultados, sem arquivamento.", acompanhamento, (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-h-11 items-center gap-2">
            <Checkbox id="todos-proximo" className="h-5 w-5" checked={selecionaveis.length > 0 && selecionados.length === selecionaveis.length} disabled={!selecionaveis.length}
              onCheckedChange={(c) => setMarcados(c === true ? selecionaveis.map(i => i.dossie.id) : [])} />
            <Label htmlFor="todos-proximo">Selecionar todas com prazo validado ({selecionaveis.length})</Label>
          </div>
          <Button variant="outline" disabled={!selecionados.length} onClick={() => setDecisoes(d => ({ ...d, ...Object.fromEntries(selecionados.map(i => [i.dossie.id, { ...d[i.dossie.id], retirada: "acompanhar" }])) }))}>
            Simular retirada das selecionadas ({selecionados.length})
          </Button>
        </div>
      ))}
      {grupo("Ajuste de texto", "Rascunho em julgamento: a troca de texto é oferecida, sem publicar e sem mudar a situação.", daTrilha("ajuste"))}

      <section data-testid="excecoes-registradas" className="space-y-2 rounded-xl border border-border p-3">
        <h3 className="text-base font-semibold font-heading text-foreground">Fora deste lote</h3>
        {EXCECOES_REGISTRADAS.map(x => (
          <div key={x.id} className="space-y-1 text-sm text-foreground">
            <p className="font-medium">{x.titulo}{arquivado107 ? ` · situação lida agora: ${arquivado107.status_curadoria === "descartado" ? "arquivado" : arquivado107.status_curadoria}` : ""}</p>
            <p className="break-words">{x.texto}</p>
          </div>
        ))}
        <p className="break-words text-sm text-foreground">{cincoConfap.length} CONFAP em acompanhamento confirmado{cincoConfap.length ? ` (${cincoConfap.map(e => e.numero).sort().join(", ")})` : ""}: continuam não selecionáveis e fora de qualquer lote.</p>
        <p className="text-sm text-muted-foreground">Editais já publicados ou arquivados não entram nesta prévia. Nenhum evento ou envio é criado.</p>
      </section>
    </div>
  );
};

export default ProximoLotePrevia;
