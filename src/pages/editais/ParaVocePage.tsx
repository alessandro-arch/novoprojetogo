import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import FonteBadge from "@/components/operon/FonteBadge";
import { SeguirEditalCompacto } from "@/components/operon/SeguirEditalButton";
import { ErroOperon, PrazoBadge, PrazoTexto, RestricaoIes } from "@/components/operon/PortalEditalUI";
import { ValorCompacto } from "@/components/operon/ValorEdital";
import { usePortalOperon } from "@/components/operon/usePortalOperon";
import { lerTemas, salvarTemas, separarTemas, sugerir } from "@/lib/operon-para-voce";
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
  const [temas, setTemas] = useState<string[]>([]);
  const [texto, setTexto] = useState("");
  const [editando, setEditando] = useState(false);

  useEffect(() => {
    if (!user?.id) return;
    const salvos = lerTemas(user.id);
    setTemas(salvos); setTexto(salvos.join("; "));
  }, [user?.id]);

  const salvar = (ev: React.FormEvent) => {
    ev.preventDefault();
    const novos = separarTemas(texto);
    setTemas(novos); setTexto(novos.join("; ")); setEditando(false);
    if (user?.id) salvarTemas(user.id, novos);
  };

  const rows = lista.data ?? [];
  const [primeiro, ...outros] = sugerir(rows, temas);
  const meus = rows.filter(e => seguidosIds.has(e.id));
  const formulario = editando || !temas.length;

  return <>
    <div className="space-y-1">
      <h1 className="text-2xl md:text-3xl font-bold font-heading">Para você</h1>
      <p className="text-muted-foreground">Os editais abertos que combinam com os seus temas e os que você segue.</p>
    </div>

    <Card className="rounded-xl"><CardContent className="p-4 md:p-5">
      {formulario ? <form onSubmit={salvar} className="space-y-2">
        <Label htmlFor="temas">Com o que você pesquisa?</Label>
        <div className="flex flex-col sm:flex-row gap-2">
          <Input id="temas" value={texto} onChange={ev => setTexto(ev.target.value)} placeholder="Ex.: microbiologia do solo; biotecnologia; clima" />
          <Button type="submit">Mostrar meus editais</Button>
        </div>
        <p className="text-sm text-muted-foreground">Separe os temas com ponto e vírgula. Eles ficam salvos só neste navegador.</p>
      </form> : <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm text-muted-foreground">Seus temas:</span>
        {temas.map(t => <Badge key={t} variant="secondary">{t}</Badge>)}
        <Button variant="ghost" size="sm" onClick={() => setEditando(true)}>Alterar</Button>
      </div>}
    </CardContent></Card>

    {lista.isError ? <ErroOperon retry={() => lista.refetch()} /> : lista.isLoading ? <Skeleton className="h-56 rounded-xl" /> : <>
      <section className="space-y-3" aria-labelledby="comece">
        <h2 id="comece" className="text-lg font-bold font-heading">{temas.length ? "Comece por este edital" : "Fecham primeiro"}</h2>
        {primeiro ? <>
          <CartaoEdital e={primeiro.edital} temas={primeiro.temas} seguindo={seguidosIds.has(primeiro.edital.id)} destaque />
          {outros.length > 0 && <div className="grid gap-3 md:grid-cols-2">{outros.slice(0, 4).map(s => <CartaoEdital key={s.edital.id} e={s.edital} temas={s.temas} seguindo={seguidosIds.has(s.edital.id)} />)}</div>}
          <p className="text-sm text-muted-foreground">A sugestão compara seus temas com a ficha. Confirme no texto oficial se você pode enviar proposta.</p>
        </> : <p className="rounded-xl border border-border bg-card p-4 text-muted-foreground">{temas.length ? "Nenhum edital aberto combina com esses temas agora. Tente termos mais amplos ou explore todos." : "Nenhum edital aberto no momento."}</p>}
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
