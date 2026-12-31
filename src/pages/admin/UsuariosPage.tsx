import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { MODULOS } from "@/lib/acesso-contas";
import {
  EDITAVEIS, duplicada, editarPessoa, enviarLinkDeSenha, filtrar, instituicoes, listarPessoas, type Campo, type Pessoa,
} from "@/lib/admin-usuarios";

const nomeModulo = (id: string) => MODULOS.find(m => m.id === id)?.nome ?? id;
const data = (t?: string | null) => t ? new Date(t).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" }) : "nunca";
const mensagem = (e: unknown) => e instanceof Error ? e.message : "Não foi possível concluir.";

function Ficha({ p }: { p: Pessoa }) {
  const cache = useQueryClient();
  const original = Object.fromEntries(EDITAVEIS.map(([k]) => [k, p[k] ?? ""])) as Record<Campo, string>;
  const [form, setForm] = useState(original);
  const [confirmando, setConfirmando] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const mudou = Object.fromEntries(Object.entries(form).filter(([k, v]) => v !== original[k as Campo])) as Partial<Record<Campo, string>>;

  const fazer = async (acao: () => Promise<void>, ok: string) => {
    setOcupado(true);
    try { await acao(); toast.success(ok); }
    catch (e) { toast.error(mensagem(e)); }
    finally { setOcupado(false); setConfirmando(false); }
  };

  return <div className="space-y-4 border-t border-border pt-4">
    <dl className="grid gap-x-4 gap-y-1 text-sm sm:grid-cols-[10rem_1fr]">
      <dt className="text-muted-foreground">Último acesso</dt><dd>{p.id ? data(p.ultimo_acesso) : "ainda não criou a conta"}</dd>
      {p.id && <><dt className="text-muted-foreground">Duas etapas</dt><dd>{p.duas_etapas ? "Ativada" : "Não ativada"}</dd></>}
      <dt className="text-muted-foreground">Gestão</dt><dd>{p.gestao.map(g => `${g.org}: ${g.papel} (${g.status})`).join("; ") || "sem vínculo"}</dd>
      <dt className="text-muted-foreground">Service Desk</dt><dd>{p.servicedesk.map(s => `${s.org}: ${s.tipo}${s.matricula ? ` ${s.matricula}` : ""} (${s.status})`).join("; ") || "sem cadastro"}</dd>
      <dt className="text-muted-foreground">Contas</dt><dd>{p.contas.map(c => `${c.nome}: ${c.modulos.map(nomeModulo).join(", ")}${c.status === "suspensa" ? " (suspensa)" : ""}`).join("; ") || "nenhuma"}</dd>
      <dt className="text-muted-foreground">Papéis</dt><dd>{[...p.papeis, p.fomento && `fomento ${p.fomento}`, p.curador && "curador"].filter(Boolean).join(", ") || "nenhum"}</dd>
    </dl>
    {duplicada(p) && <p className="text-sm text-destructive">Esta pessoa é de uma instituição e também tem conta individual.</p>}

    {p.id && <form className="space-y-3" onSubmit={ev => {
      ev.preventDefault();
      fazer(async () => { await editarPessoa(p.id!, mudou); await cache.invalidateQueries({ queryKey: ["admin-usuarios"] }); }, "Dados salvos.");
    }}>
      <div className="grid gap-3 sm:grid-cols-2">
        {EDITAVEIS.map(([k, rotulo]) => <div key={k} className="space-y-1">
          <Label htmlFor={`${k}-${p.id}`}>{rotulo}</Label>
          <Input id={`${k}-${p.id}`} value={form[k]} onChange={ev => setForm(f => ({ ...f, [k]: ev.target.value }))} />
        </div>)}
      </div>
      <p className="text-xs text-muted-foreground">O e-mail é o login e não é alterado aqui.</p>
      <Button type="submit" disabled={ocupado || !Object.keys(mudou).length}>Salvar dados</Button>
    </form>}

    <div className="flex flex-wrap items-center gap-2">
      {p.id && p.email && (confirmando
        ? <>
          <span className="text-sm">Enviar o link para {p.email}?</span>
          <Button size="sm" disabled={ocupado} onClick={() => fazer(() => enviarLinkDeSenha(p), "Link de senha enviado.")}>Enviar</Button>
          <Button size="sm" variant="ghost" onClick={() => setConfirmando(false)}>Cancelar</Button>
        </>
        : <Button variant="outline" size="sm" onClick={() => setConfirmando(true)}>Enviar link de senha</Button>)}
      <Button asChild variant="outline" size="sm"><Link to="/admin/contas">Editar acessos</Link></Button>
    </div>
  </div>;
}

const PAGINA = 50;

export default function UsuariosPage() {
  const pessoas = useQuery({ queryKey: ["admin-usuarios"], queryFn: listarPessoas, retry: false });
  const [busca, setBusca] = useState("");
  const [grupo, setGrupo] = useState("");
  const [aberta, setAberta] = useState<string | null>(null);
  const [limite, setLimite] = useState(PAGINA);

  const todas = pessoas.data ?? [];
  const grupos = [...new Set(todas.flatMap(instituicoes))].sort((a, b) => a.localeCompare(b, "pt-BR"));
  const lista = filtrar(todas, busca, grupo);

  return <main className="container mx-auto max-w-3xl px-4 py-6 space-y-4">
    <div className="space-y-1">
      <Button asChild variant="link" className="px-0"><Link to="/admin">Voltar ao painel</Link></Button>
      <h1 className="text-2xl md:text-3xl font-bold font-heading">Usuários</h1>
      <p className="text-muted-foreground">Todas as pessoas do ProjetoGO, por instituição e individuais.</p>
    </div>

    <div className="flex flex-wrap gap-2">
      <Button size="sm" variant={!grupo ? "default" : "outline"} aria-pressed={!grupo} onClick={() => { setGrupo(""); setLimite(PAGINA); }}>Todos ({todas.length})</Button>
      {grupos.map(g => <Button key={g} size="sm" variant={grupo === g ? "default" : "outline"} aria-pressed={grupo === g} className="h-auto whitespace-normal py-1.5"
        onClick={() => { setGrupo(g); setLimite(PAGINA); }}>{g} ({todas.filter(p => instituicoes(p).includes(g)).length})</Button>)}
    </div>
    <Input value={busca} onChange={ev => { setBusca(ev.target.value); setLimite(PAGINA); }} placeholder="Buscar por nome, e-mail ou matrícula" aria-label="Buscar pessoa" />

    {pessoas.isLoading ? <p className="text-muted-foreground">Carregando...</p>
      : pessoas.isError ? <p className="rounded-xl border border-border bg-card p-4 text-muted-foreground">Não foi possível carregar os usuários.</p>
      : lista.length === 0 ? <p className="text-muted-foreground">Ninguém encontrado.</p>
      : lista.slice(0, limite).map((p, i) => {
        const chave = p.id ?? `${p.email ?? p.nome}-${p.servicedesk[0]?.matricula ?? i}`;
        const expandida = aberta === chave;
        return <Card key={chave} className="rounded-xl"><CardContent className="p-4 space-y-3">
          <button type="button" className="flex w-full flex-wrap items-center justify-between gap-2 text-left" aria-expanded={expandida} onClick={() => setAberta(expandida ? null : chave)}>
            <span className="min-w-0">
              <span className="block font-semibold font-heading">{p.nome || p.email}</span>
              <span className="block break-all text-sm text-muted-foreground">{p.email ?? "sem e-mail"}</span>
            </span>
            <span className="flex flex-wrap gap-1">
              {!p.id && <Badge variant="outline">Sem conta</Badge>}
              {p.gestao.length > 0 && <Badge variant="secondary">Gestão</Badge>}
              {p.servicedesk.length > 0 && <Badge variant="secondary">Service Desk</Badge>}
              {p.contas.some(c => c.modulos.includes("operon")) && <Badge variant="secondary">Operon</Badge>}
              {duplicada(p) && <Badge variant="destructive">Duplicada</Badge>}
            </span>
          </button>
          {expandida && <Ficha p={p} />}
        </CardContent></Card>;
      })}
    {lista.length > limite && <Button variant="outline" onClick={() => setLimite(l => l + PAGINA)}>Mostrar mais ({lista.length - limite})</Button>}
  </main>;
}
