import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import FonteBadge from "@/components/operon/FonteBadge";
import { SeguirEditalCompacto } from "@/components/operon/SeguirEditalButton";
import { ErroOperon, PrazoBadge, PrazoTexto, RestricaoIes } from "@/components/operon/PortalEditalUI";
import { ValorCompacto } from "@/components/operon/ValorEdital";
import { usePortalOperon } from "@/components/operon/usePortalOperon";
import { sugerir } from "@/lib/operon-para-voce";
import { carregarPerfil } from "@/lib/operon-perfil";
import type { EditalPublicado } from "@/lib/operon-portal";

function CartaoEdital({ e, temas, seguindo, destaque = false }: { e: EditalPublicado; temas?: string[]; seguindo: boolean; destaque?: boolean }) {
  return <Card className={`rounded-xl ${destaque ? "border-primary/40" : ""}`}>
    <CardContent className="p-4 md:p-5 space-y-3">
      <div className="flex flex-wrap items-center gap-1.5"><FonteBadge slug={e.oe_fonte?.slug} nome={e.oe_fonte?.nome} /><PrazoBadge e={e} /></div>
      <h3 className={`font-semibold font-heading break-words ${destaque ? "text-xl md:text-2xl" : ""}`}>{e.titulo}</h3>
      {!!temas?.length && <div className="flex flex-wrap items-center gap-1.5 text-sm"><span className="text-muted-foreground">Combina com:</span>{temas.map(t => <Badge key={t} variant="secondary">{t}</Badge>)}</div>}
      {destaque && e.resumo_tldr && <p className="text-muted-foreground line-clamp-3">{e.resumo_tldr}</p>}
      <RestricaoIes e={e} />
      <div><ValorCompacto e={e} /></div>
      <div><PrazoTexto e={e} /></div>
      <div className="flex flex-wrap gap-2">
        <Button asChild size="sm"><Link to={`/editais/${e.id}`}>Ver edital<ArrowRight /></Link></Button>
        <SeguirEditalCompacto editalId={e.id} seguindo={seguindo} titulo={e.titulo} />
      </div>
    </CardContent>
  </Card>;
}

export default function ParaVocePage() {
  const { user, lista, seguidos, seguidosIds } = usePortalOperon();
  const perfil = useQuery({ queryKey: ["operon-perfil", user?.id], enabled: !!user?.id, queryFn: () => carregarPerfil(user!.id) });
  const completo = !!perfil.data?.concluido_em;
  const temas = completo ? perfil.data!.palavras_chave : [];

  const rows = lista.data ?? [];
  const [primeiro, ...outros] = sugerir(rows, temas);
  const meus = rows.filter(e => seguidosIds.has(e.id));

  return <>
    <div className="space-y-1">
      <h1 className="text-2xl md:text-3xl font-bold font-heading">Para você</h1>
      <p className="text-muted-foreground">Os editais abertos que combinam com o seu perfil e os que você segue.</p>
    </div>

    {perfil.isError ? <ErroOperon retry={() => perfil.refetch()} /> : !perfil.isLoading && <Card className={`rounded-xl ${completo ? "" : "border-primary/40"}`}><CardContent className="p-4 md:p-5">
      {completo ? <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm text-muted-foreground">Seus temas:</span>
        {temas.map(t => <Badge key={t} variant="secondary">{t}</Badge>)}
        <Button asChild variant="ghost" size="sm"><Link to="/editais/perfil">Editar perfil</Link></Button>
      </div> : <div className="space-y-2">
        <h2 className="text-lg font-bold font-heading">Comece pelo seu perfil</h2>
        <p className="text-muted-foreground">Em três etapas, as sugestões passam a considerar o que você pesquisa.</p>
        <Button asChild><Link to="/editais/perfil">Criar meu perfil<ArrowRight /></Link></Button>
      </div>}
    </CardContent></Card>}

    {lista.isError ? <ErroOperon retry={() => lista.refetch()} /> : lista.isLoading ? <Skeleton className="h-56 rounded-xl" /> : <>
      <section className="space-y-3" aria-labelledby="comece">
        <h2 id="comece" className="text-lg font-bold font-heading">{temas.length ? "Comece por este edital" : "Fecham primeiro"}</h2>
        {primeiro ? <>
          <CartaoEdital e={primeiro.edital} temas={primeiro.temas} seguindo={seguidosIds.has(primeiro.edital.id)} destaque />
          {outros.length > 0 && <div className="grid gap-3 md:grid-cols-2">{outros.slice(0, 4).map(s => <CartaoEdital key={s.edital.id} e={s.edital} temas={s.temas} seguindo={seguidosIds.has(s.edital.id)} />)}</div>}
          <p className="text-sm text-muted-foreground">A sugestão compara seus temas com a ficha. Confirme no texto oficial se você pode enviar proposta.</p>
        </> : <p className="rounded-xl border border-border bg-card p-4 text-muted-foreground">{temas.length ? "Nenhum edital aberto combina com o seu perfil agora. Ajuste as palavras-chave ou explore todos." : "Nenhum edital aberto no momento."}</p>}
        <Button asChild variant="outline"><Link to="/editais/chamadas?aba=abertos">Explorar todos os editais</Link></Button>
      </section>

      <section className="space-y-3" aria-labelledby="meus">
        <h2 id="meus" className="text-lg font-bold font-heading">Meus editais</h2>
        {seguidos.isError ? <ErroOperon retry={() => seguidos.refetch()} />
          : meus.length ? <div className="grid gap-3 md:grid-cols-2">{meus.map(e => <CartaoEdital key={e.id} e={e} seguindo />)}</div>
          : <p className="rounded-xl border border-border bg-card p-4 text-muted-foreground">Você ainda não segue nenhum edital. Toque em Seguir para receber as mudanças por e-mail.</p>}
      </section>
    </>}
  </>;
}
