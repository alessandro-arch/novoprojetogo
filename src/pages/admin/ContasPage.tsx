import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  MODULOS, criarConta, definirModulo, definirStatus, ehEmail, incluirEntrada, listarContas, moduloVigente,
  normalizarEntrada, retirarDominio, retirarEmail, type Conta, type Modulo,
} from "@/lib/acesso-contas";

type Acao = (fazer: () => Promise<void>) => Promise<boolean>;

function CartaoConta({ c, agir }: { c: Conta; agir: Acao }) {
  const [nova, setNova] = useState("");
  const hoje = new Date().toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" });
  const individual = c.tipo === "individual";

  return <Card className="rounded-xl"><CardContent className="p-4 md:p-5 space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="font-semibold font-heading text-lg">{c.nome}</h3>
        <Badge variant="secondary">{individual ? "Individual" : "Instituição"}</Badge>
        {c.status === "suspensa" && <Badge variant="destructive">Suspensa</Badge>}
      </div>
      <Button variant="outline" size="sm" onClick={() => agir(() => definirStatus(c.id, c.status === "ativa" ? "suspensa" : "ativa"))}>
        {c.status === "ativa" ? "Suspender" : "Reativar"}
      </Button>
    </div>

    <fieldset className="space-y-2">
      <legend className="text-sm font-semibold">Módulos e vencimento</legend>
      {MODULOS.map(m => {
        const atual = c.acesso_modulos.find(x => x.modulo === m.id);
        return <div key={m.id} className="flex flex-wrap items-center gap-3">
          <Label className="flex w-48 items-center gap-2 font-normal">
            <Checkbox checked={!!atual} onCheckedChange={v => agir(() => definirModulo(c.id, m.id, v === true, atual?.valido_ate ?? null))} />{m.nome}
          </Label>
          {atual && <Input type="date" className="w-44" aria-label={`Vencimento de ${m.nome} em ${c.nome}`} value={atual.valido_ate ?? ""}
            onChange={ev => agir(() => definirModulo(c.id, m.id, true, ev.target.value || null))} />}
          {atual && !moduloVigente(atual.valido_ate, hoje) && <Badge variant="destructive">Vencido</Badge>}
        </div>;
      })}
    </fieldset>

    <div className="space-y-2">
      <p className="text-sm font-semibold">Quem entra {!individual && c.licencas ? `(${c.acesso_emails.length} de ${c.licencas} e-mails)` : ""}</p>
      <div className="flex flex-wrap gap-2">
        {c.acesso_dominios.map(d => <Button key={d.dominio} variant="secondary" size="sm" aria-label={`Retirar ${d.dominio}`} onClick={() => agir(() => retirarDominio(c.id, d.dominio))}>@{d.dominio} ×</Button>)}
        {c.acesso_emails.map(e => <Button key={e.email} variant="secondary" size="sm" aria-label={`Retirar ${e.email}`} onClick={() => agir(() => retirarEmail(c.id, e.email))}>{e.email} ×</Button>)}
      </div>
      <form className="flex gap-2" onSubmit={async ev => { ev.preventDefault(); if (nova.trim() && await agir(() => incluirEntrada(c.id, nova))) setNova(""); }}>
        <Input value={nova} onChange={ev => setNova(ev.target.value)} aria-label={`Incluir em ${c.nome}`} placeholder={individual ? "e-mail da pessoa" : "e-mail ou domínio"} />
        <Button type="submit" variant="outline">Incluir</Button>
      </form>
    </div>
  </CardContent></Card>;
}

export default function ContasPage() {
  const cache = useQueryClient();
  const contas = useQuery({ queryKey: ["acesso-contas"], queryFn: listarContas, retry: false });
  const [tipo, setTipo] = useState<Conta["tipo"]>("individual");
  const [nome, setNome] = useState("");
  const [modulos, setModulos] = useState<Modulo[]>(["operon"]);
  const [validoAte, setValidoAte] = useState("");
  const [licencas, setLicencas] = useState("");
  const [entrada, setEntrada] = useState("");

  const agir: Acao = async fazer => {
    try { await fazer(); return true; }
    catch (erro) { toast.error(erro instanceof Error ? erro.message : "Não foi possível salvar."); return false; }
    finally { await cache.invalidateQueries({ queryKey: ["acesso-contas"] }); }
  };

  const individual = tipo === "individual";
  const v = normalizarEntrada(entrada);
  const falta = nome.trim().length < 2 ? "Informe o nome" : !modulos.length ? "Marque ao menos um módulo"
    : !v ? (individual ? "Informe o e-mail" : "Informe o domínio ou um e-mail")
    : individual && !ehEmail(v) ? "Conta individual precisa de um e-mail" : "";

  const criar = async (ev: React.FormEvent) => {
    ev.preventDefault();
    if (falta) return;
    const ok = await agir(() => criarConta({ tipo, nome, modulos, validoAte: validoAte || null, licencas: Number(licencas) || null, entrada }));
    if (ok) { setNome(""); setEntrada(""); setLicencas(""); toast.success("Conta criada."); }
  };

  return <main className="container mx-auto max-w-3xl px-4 py-6 space-y-5">
    <div className="space-y-1">
      <Button asChild variant="link" className="px-0"><Link to="/admin">Voltar ao painel</Link></Button>
      <h1 className="text-2xl md:text-3xl font-bold font-heading">Contas e acessos</h1>
      <p className="text-muted-foreground">Cada conta tem seus módulos, o vencimento e quem pode entrar.</p>
    </div>

    <Card className="rounded-xl"><CardContent className="p-4 md:p-5">
      <form onSubmit={criar} className="space-y-4">
        <h2 className="text-lg font-bold font-heading">Nova conta</h2>
        <div className="flex gap-2">
          {(["individual", "instituicao"] as const).map(t => <Button key={t} type="button" variant={tipo === t ? "default" : "outline"} aria-pressed={tipo === t} onClick={() => setTipo(t)}>{t === "individual" ? "Pessoa" : "Instituição"}</Button>)}
        </div>
        <div className="space-y-2"><Label htmlFor="nome">Nome</Label><Input id="nome" value={nome} onChange={ev => setNome(ev.target.value)} /></div>
        <fieldset className="space-y-2">
          <legend className="text-sm font-semibold">Módulos</legend>
          <div className="flex flex-wrap gap-4">{MODULOS.map(m => <Label key={m.id} className="flex items-center gap-2 font-normal">
            <Checkbox checked={modulos.includes(m.id)} onCheckedChange={x => setModulos(a => x === true ? [...a, m.id] : a.filter(i => i !== m.id))} />{m.nome}
          </Label>)}</div>
        </fieldset>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-2"><Label htmlFor="validade">Vencimento (vazio = sem prazo)</Label><Input id="validade" type="date" value={validoAte} onChange={ev => setValidoAte(ev.target.value)} /></div>
          {!individual && <div className="space-y-2"><Label htmlFor="licencas">Limite de e-mails listados</Label><Input id="licencas" type="number" min={1} value={licencas} onChange={ev => setLicencas(ev.target.value)} /></div>}
        </div>
        <div className="space-y-2">
          <Label htmlFor="entrada">{individual ? "E-mail da pessoa" : "Domínio ou e-mail"}</Label>
          <Input id="entrada" value={entrada} onChange={ev => setEntrada(ev.target.value)} placeholder={individual ? "nome@exemplo.com" : "uvv.br"} />
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={!!falta}>Criar conta</Button>
          {falta && <span className="text-sm text-muted-foreground">{falta}</span>}
        </div>
        <p className="text-sm text-muted-foreground">Nenhum convite é enviado. A pessoa entra ou se cadastra com o e-mail liberado.</p>
      </form>
    </CardContent></Card>

    {contas.isError ? <p className="rounded-xl border border-border bg-card p-4 text-muted-foreground">Não foi possível carregar as contas.</p>
      : contas.data?.length === 0 ? <p className="text-muted-foreground">Nenhuma conta criada.</p>
      : contas.data?.map(c => <CartaoConta key={c.id} c={c} agir={agir} />)}
  </main>;
}
