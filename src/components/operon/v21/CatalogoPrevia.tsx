import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { AlertTriangle, Bell, BellRing, Landmark, Scale } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import FonteBadge from "@/components/operon/FonteBadge";
import AbrangenciaBadge from "@/components/operon/AbrangenciaBadge";
import MatrizElegibilidade from "@/components/operon/v21/Elegibilidade";
import Cronograma, { PrazoOficial } from "@/components/operon/v21/Cronograma";
import {
  avisoFinsLucrativos, BASE_LEGAL_ICT, FILTROS_PADRAO, filtrarCatalogo, naturezasDoFiltro, publicoElegivel, ROTULO_NATUREZA, ROTULO_PAPEL, ROTULO_SITUACAO_CHAMADA,
  ROTULO_TIPO, situacaoDaChamada, type FichaV21, type FiltrosCatalogo,
} from "@/lib/operon-v21";
import { AGORA_EXEMPLO, FICHAS_EXEMPLO } from "@/lib/operon-v21-exemplos";

const brl = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
const CHAVES = Object.keys(FILTROS_PADRAO) as (keyof FiltrosCatalogo)[];

function Filtro({ id, rotulo, valor, opcoes, onChange }: { id: string; rotulo: string; valor: string; opcoes: [string, string][]; onChange: (v: string) => void }) {
  return <div className="space-y-1"><Label htmlFor={id}>{rotulo}</Label>
    <Select value={valor} onValueChange={onChange}><SelectTrigger id={id}><SelectValue /></SelectTrigger>
      <SelectContent>{opcoes.map(([v, r]) => <SelectItem key={v} value={v}>{r}</SelectItem>)}</SelectContent></Select></div>;
}

const AvisoRestricao = ({ ficha }: { ficha: FichaV21 }) => {
  const a = avisoFinsLucrativos(ficha);
  if (!a) return null;
  const Icone = a.tom === "restricao" ? AlertTriangle : a.tom === "incompatibilidade" ? Landmark : Scale;
  const classe = a.tom === "restricao" ? "border-destructive/50 bg-destructive/10" : a.tom === "incompatibilidade" ? "border-2 border-dotted border-primary/60 bg-accent" : "border-warning/60 bg-warning-light";
  return <p className={`flex gap-2 rounded-lg border p-2 text-sm text-foreground ${classe}`}>
    <Icone className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" /><span>{a.texto} Confirme se a sua instituição pode participar.</span></p>;
};

export default function CatalogoPrevia() {
  const [params, setParams] = useSearchParams();
  const [seguidos, setSeguidos] = useState<Set<string>>(() => new Set(["ex-cnpq-40"]));
  const [aberta, setAberta] = useState<FichaV21 | null>(null);
  const f = Object.fromEntries(CHAVES.map(k => [k, k === "incluirCondicionadas" ? params.get(k) !== "nao" : params.get(k) ?? FILTROS_PADRAO[k]])) as unknown as FiltrosCatalogo;
  const soSeguidos = params.get("seguidos") === "sim";
  const definir = (k: string, v: string) => setParams(p => { p.set(k, v); return p; }, { replace: true });
  const { lista, semInformacao, aviso } = filtrarCatalogo(FICHAS_EXEMPLO, f, AGORA_EXEMPLO);
  const naturezas = naturezasDoFiltro(f.tipo);
  // ao trocar o participante, a natureza que ele não admite deixa de valer
  const definirTipo = (v: string) => setParams(p => {
    p.set("tipo", v);
    if (!(naturezasDoFiltro(v as FiltrosCatalogo["tipo"]) as string[]).includes(p.get("natureza") ?? "")) p.delete("natureza");
    return p;
  }, { replace: true });
  const visiveis = soSeguidos ? lista.filter(e => seguidos.has(e.id)) : lista;
  const alternar = (id: string) => setSeguidos(s => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const todos = (rotulos: Record<string, string>, todosRotulo: string, todosValor = "todos"): [string, string][] => [[todosValor, todosRotulo], ...Object.entries(rotulos)];

  return <div className="space-y-5">
    <Card className="rounded-xl"><CardContent className="space-y-4 p-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="space-y-1 sm:col-span-2"><Label htmlFor="busca">Buscar por título, fonte ou área</Label>
          <Input id="busca" value={f.busca} onChange={ev => definir("busca", ev.target.value)} placeholder="Ex.: inovação" /></div>
        <Filtro id="visao" rotulo="Visão" valor={f.visao} onChange={v => definir("visao", v)} opcoes={[["es", "Espírito Santo"], ["nacional", "Nacional (qualquer UF)"]]} />
        <Filtro id="situacao" rotulo="Situação" valor={f.situacao} onChange={v => definir("situacao", v)} opcoes={todos(ROTULO_SITUACAO_CHAMADA, "Todas", "todas")} />
        <Filtro id="abrangencia" rotulo="Abrangência" valor={f.abrangencia} onChange={v => definir("abrangencia", v)} opcoes={[["todas", "Todas"], ["estadual", "Estadual"], ["nacional", "Nacional"], ["internacional", "Internacional"]]} />
        <Filtro id="tipo" rotulo="Quem vai participar" valor={f.tipo} onChange={definirTipo} opcoes={todos(ROTULO_TIPO, "Qualquer participante")} />
        <Filtro id="natureza" rotulo="Natureza jurídica" valor={f.natureza} onChange={v => definir("natureza", v)} opcoes={[["todas", "Qualquer natureza"], ...naturezas.map((n): [string, string] => [n, ROTULO_NATUREZA[n]])]} />
        <Filtro id="papel" rotulo="Papel" valor={f.papel} onChange={v => definir("papel", v)} opcoes={todos(ROTULO_PAPEL, "Qualquer papel")} />
      </div>
      {f.tipo === "ict" && <p className="text-xs text-muted-foreground">ICT é entidade pública ou privada sem fins lucrativos ({BASE_LEGAL_ICT}). Empresas de inovação entram como Empresa.</p>}
      {f.tipo === "ies" && <p className="text-xs text-muted-foreground">Aceitar empresas privadas não significa aceitar IES com fins lucrativos: cada participante tem a sua própria regra.</p>}
      {aviso && <p role="alert" className="flex gap-2 rounded-lg border border-destructive/50 bg-destructive/10 p-2 text-sm text-foreground"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" /><span>{aviso} Escolha outra natureza ou outro participante.</span></p>}
      <div className="flex flex-wrap gap-x-6 gap-y-3">
        <div className="flex items-center gap-2"><Switch id="cond" checked={f.incluirCondicionadas} disabled={f.tipo === "todos"} onCheckedChange={v => definir("incluirCondicionadas", v ? "sim" : "nao")} /><Label htmlFor="cond">Incluir participação sob condição, como parcerias</Label></div>
        <div className="flex items-center gap-2"><Switch id="seg" checked={soSeguidos} onCheckedChange={v => definir("seguidos", v ? "sim" : "nao")} /><Label htmlFor="seg">Só as que eu acompanho ({seguidos.size})</Label></div>
      </div>
    </CardContent></Card>

    <p className="text-sm text-muted-foreground" role="status">{visiveis.length} chamada{visiveis.length === 1 ? "" : "s"}{f.tipo !== "todos" && " com participação confirmada pela curadoria para este perfil"}.</p>

    {visiveis.length === 0
      ? <p className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">Nenhuma chamada corresponde aos filtros.</p>
      : <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{visiveis.map(e => {
          const s = situacaoDaChamada(e, AGORA_EXEMPLO);
          const publico = publicoElegivel(e);
          const seguindo = seguidos.has(e.id);
          return <Card key={e.id} className="rounded-xl"><CardContent className="flex h-full flex-col gap-2 p-4">
            <div className="flex flex-wrap items-center gap-1.5"><FonteBadge slug={e.fonte.slug} nome={e.fonte.nome} />
              <Badge variant={s.situacao === "aberta" ? "default" : s.situacao === "futura" ? "outline" : "secondary"}>{s.situacao === "futura" ? s.texto : ROTULO_SITUACAO_CHAMADA[s.situacao]}</Badge>
              <AbrangenciaBadge abrangencia={e.abrangencia} /></div>
            <h3 className="font-semibold text-foreground break-words">{e.titulo}</h3>
            <p className="text-xs text-muted-foreground">{e.numero}/{e.ano}</p>
            {s.rodada && (s.situacao === "aberta" || s.situacao === "futura") ? <PrazoOficial linha={s.rodada} /> : <p className="text-sm text-muted-foreground">{s.texto}</p>}
            <p className="text-sm text-foreground"><span className="font-medium">Quem pode: </span>{publico.length ? publico.join(", ") : <span className="text-muted-foreground">a confirmar no edital</span>}</p>
            <p className="text-sm text-foreground"><span className="font-medium">Recurso: </span>{e.valor_total_reais != null ? `${brl(e.valor_total_reais)}${e.valor_tipo === "estimado" ? " (estimado)" : ""}` : e.valor_tipo === "por_agencia" ? "definido por agência" : <span className="text-muted-foreground">edital não informa</span>}</p>
            <AvisoRestricao ficha={e} />
            <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-2">
              <Button variant="outline" size="sm" onClick={() => setAberta(e)}>Ver ficha completa</Button>
              <Button variant={seguindo ? "secondary" : "ghost"} size="sm" aria-pressed={seguindo} onClick={() => alternar(e.id)}>
                {seguindo ? <BellRing className="mr-1 h-4 w-4" aria-hidden="true" /> : <Bell className="mr-1 h-4 w-4" aria-hidden="true" />}{seguindo ? "Acompanhando" : "Acompanhar"}</Button>
            </div>
          </CardContent></Card>;
        })}</div>}

    {semInformacao.length > 0 && <div className="rounded-xl border border-dashed border-border p-4 text-sm">
      <p className="font-medium text-foreground">{semInformacao.length} chamada{semInformacao.length === 1 ? "" : "s"} sem informação confirmada para este perfil</p>
      <p className="text-muted-foreground">Não entram na lista acima porque a participação não foi confirmada. Isso não é uma autorização nem uma proibição: consulte o edital.</p>
      <ul className="mt-2 list-disc pl-5 text-muted-foreground">{semInformacao.map(e => <li key={e.id}><button type="button" className="underline underline-offset-2 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded" onClick={() => setAberta(e)}>{e.fonte.nome} {e.numero}/{e.ano}: {e.titulo}</button></li>)}</ul>
    </div>}

    <Dialog open={!!aberta} onOpenChange={o => { if (!o) setAberta(null); }}>
      <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
        {aberta && <><DialogHeader><DialogTitle className="break-words">{aberta.titulo}</DialogTitle>
          <DialogDescription>{aberta.fonte.nome} {aberta.numero}/{aberta.ano}. Resumo feito pela curadoria. Confirme no texto oficial do edital.</DialogDescription></DialogHeader>
          <div className="space-y-5">
            {aberta.resumo_tldr && <p className="text-sm text-foreground">{aberta.resumo_tldr}</p>}
            <AvisoRestricao ficha={aberta} />
            <section className="space-y-2"><h4 className="text-sm font-semibold text-foreground">Quem pode participar</h4><MatrizElegibilidade linhas={aberta.elegibilidade} documentos={aberta.documentos} /></section>
            <section className="space-y-2"><h4 className="text-sm font-semibold text-foreground">Cronograma</h4><Cronograma linhas={aberta.rodadas} agora={AGORA_EXEMPLO} /></section>
          </div></>}
      </DialogContent>
    </Dialog>
  </div>;
}
