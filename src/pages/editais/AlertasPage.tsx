import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Mail } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import TelegramAlertas from "@/components/operon/TelegramAlertas";
import FonteBadge from "@/components/operon/FonteBadge";
import { SeguirEditalCompacto } from "@/components/operon/SeguirEditalButton";
import { ErroOperon, PrazoTexto } from "@/components/operon/PortalEditalUI";
import { usePortalOperon } from "@/components/operon/usePortalOperon";
import { carregarEventosPublicados, rotuloEvento } from "@/lib/operon-portal";
import { fmtData } from "@/pages/editais/CuradoriaPage";

const LIMITE_ATUALIZACOES = 20;
const trechoValor = (valor: string) => valor.length > 220 ? `${valor.slice(0, 220).trimEnd()}…` : valor;

export default function AlertasPage() {
  const { user, lista, seguidos, seguidosIds } = usePortalOperon();
  const editais = (lista.data ?? []).filter(e => seguidosIds.has(e.id));
  const idsSeguidos = [...seguidosIds].sort();
  const eventosQ = useQuery({
    queryKey: ["oe-portal-eventos-seguidos", user?.id, idsSeguidos],
    enabled: !!user && idsSeguidos.length > 0,
    queryFn: () => carregarEventosPublicados(undefined, idsSeguidos),
  });
  const editaisPorId = new Map((lista.data ?? []).map(e => [e.id, e]));
  const atualizacoes = [...(eventosQ.data ?? [])]
    .filter(evento => evento.liberado === true)
    .sort((a, b) => Date.parse(b.ocorrido_em) - Date.parse(a.ocorrido_em))
    .slice(0, LIMITE_ATUALIZACOES);
  return <>
    <div className="space-y-1"><h1 className="text-2xl md:text-3xl font-bold font-heading">Meus alertas</h1><p className="text-sm text-muted-foreground">Escolha como receber avisos dos editais que você segue.</p></div>
    <section className="rounded-xl border border-border bg-card p-4 flex items-start gap-3" aria-label="E-mail">
      <Mail className="h-5 w-5 mt-0.5 text-primary" aria-hidden="true" />
      <div><h2 className="font-semibold">E-mail, canal padrão</h2><p className="text-sm text-muted-foreground">Avisos dos editais seguidos chegam em {user?.email ?? "seu e-mail"}.</p></div>
    </section>
    <section id="meus-alertas" aria-label="Telegram" tabIndex={-1} className="scroll-mt-20 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"><TelegramAlertas /></section>
    <section className="space-y-3" aria-labelledby="seguidos-titulo">
      <h2 id="seguidos-titulo" className="font-semibold font-heading">Editais seguidos {seguidos.data && <span className="text-muted-foreground tabular-nums">({seguidosIds.size})</span>}</h2>
      {lista.isLoading || seguidos.isLoading ? <Skeleton className="h-24 rounded-xl" />
        : lista.isError || seguidos.isError ? <ErroOperon retry={() => { lista.refetch(); seguidos.refetch(); }} />
          : !editais.length ? <p className="text-sm text-muted-foreground">Você ainda não segue nenhum edital. Use o botão Seguir em <Link to="/editais/chamadas" className="underline">Chamadas</Link>.</p>
            : <ul className="divide-y divide-border rounded-xl border border-border bg-card">{editais.map(e => <li key={e.id} className="p-3 flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0 space-y-1"><Link to={`/editais/${e.id}`} className="font-medium hover:underline break-words">{e.titulo}</Link><div className="flex flex-wrap items-center gap-2"><FonteBadge slug={e.oe_fonte?.slug} nome={e.oe_fonte?.nome} /><PrazoTexto e={e} /></div></div>
              <SeguirEditalCompacto editalId={e.id} seguindo titulo={e.titulo} />
            </li>)}</ul>}
    </section>
    <section className="space-y-3" aria-labelledby="atualizacoes-titulo">
      <div className="space-y-1">
        <h2 id="atualizacoes-titulo" className="font-semibold font-heading">Atualizações dos editais que você segue</h2>
        <p className="text-sm text-muted-foreground">Estas são as mesmas atualizações que geram o aviso por e-mail.</p>
      </div>
      {seguidos.isLoading || lista.isLoading || (idsSeguidos.length > 0 && eventosQ.isLoading) ? <Skeleton className="h-32 rounded-xl" />
        : seguidos.isError || lista.isError || eventosQ.isError ? <ErroOperon retry={() => { lista.refetch(); seguidos.refetch(); if (idsSeguidos.length) eventosQ.refetch(); }} />
          : !idsSeguidos.length ? <p className="text-sm text-muted-foreground">Você ainda não segue nenhum edital, então não há atualizações para mostrar.</p>
            : !atualizacoes.length ? <p className="text-sm text-muted-foreground">Nenhuma atualização publicada nos editais que você segue.</p>
              : <ul className="divide-y divide-border rounded-xl border border-border bg-card">{atualizacoes.map(evento => {
                const edital = editaisPorId.get(evento.edital_id);
                const valorNovo = evento.valor_novo?.trim();
                return <li key={evento.id} className="p-4 space-y-2">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                    <Link to={`/editais/${evento.edital_id}`} className="font-medium hover:underline break-words">{edital?.titulo || "Edital"}</Link>
                    <Badge variant="secondary">{rotuloEvento(evento.tipo)}</Badge>
                    <time dateTime={evento.ocorrido_em} className="text-xs text-muted-foreground">{fmtData(evento.ocorrido_em)}</time>
                  </div>
                  {valorNovo && <p className="text-sm text-muted-foreground whitespace-pre-line break-words">{trechoValor(valorNovo)}</p>}
                </li>;
              })}</ul>}
    </section>
  </>;
}
