import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { ErroOperon } from "@/components/operon/PortalEditalUI";
import { useAuth } from "@/contexts/AuthContext";
import { lerTemas, separarTemas } from "@/lib/operon-para-voce";
import { PERFIL_VAZIO, apagarPerfil, buscarOrcid, carregarPerfil, lerLattes, lerOrcid, perfilCompleto, salvarPerfil, type Perfil } from "@/lib/operon-perfil";

const ETAPAS = ["Seus links", "Confira", "Complete"];

function Opcoes({ titulo, ajuda, opcoes, valor, varias, exclusiva, mudar }: {
  titulo: string; ajuda: string; opcoes: string[]; valor: string[]; varias?: boolean; exclusiva?: string; mudar: (v: string[]) => void;
}) {
  const escolher = (o: string) => {
    if (valor.includes(o)) return mudar(valor.filter(x => x !== o));
    if (!varias || o === exclusiva) return mudar([o]);
    mudar([...valor.filter(x => x !== exclusiva), o]);
  };
  return <fieldset className="space-y-2">
    <legend className="font-semibold">{titulo}</legend>
    <p className="text-sm text-muted-foreground">{ajuda}</p>
    <div className="flex flex-wrap gap-2">
      {opcoes.map(o => <Button key={o} type="button" variant={valor.includes(o) ? "default" : "outline"} aria-pressed={valor.includes(o)} onClick={() => escolher(o)}>{o}</Button>)}
    </div>
  </fieldset>;
}

export default function PerfilPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const cache = useQueryClient();
  const consulta = useQuery({ queryKey: ["operon-perfil", user?.id], enabled: !!user?.id, queryFn: () => carregarPerfil(user!.id) });

  const [p, setP] = useState<Perfil>(PERFIL_VAZIO);
  const [etapa, setEtapa] = useState(0);
  const [orcid, setOrcid] = useState("");
  const [lattes, setLattes] = useState("");
  const [semOrcid, setSemOrcid] = useState(false);
  const [nova, setNova] = useState("");
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => {
    if (!user?.id || consulta.data === undefined) return;
    const salvo = consulta.data ?? { ...PERFIL_VAZIO, palavras_chave: lerTemas(user.id) };
    setP(salvo); setOrcid(salvo.orcid); setLattes(salvo.lattes_url);
    setSemOrcid(!!consulta.data && !salvo.orcid);
  }, [user?.id, consulta.data]);

  if (consulta.isError) return <ErroOperon retry={() => consulta.refetch()} />;
  if (consulta.isLoading || !user?.id) return <Skeleton className="h-64 rounded-xl" />;

  const mudar = <K extends keyof Perfil>(chave: K, valor: Perfil[K]) => setP(a => ({ ...a, [chave]: valor }));
  const orcidOk = lerOrcid(orcid);
  const lattesOk = lerLattes(lattes);

  const faltaLinks = !semOrcid && !orcidOk ? "Informe um ORCID válido ou marque que não tem"
    : lattes.trim() && !lattesOk ? "Confira o link do Lattes"
    : !p.consentimento_lgpd ? "Falta a sua autorização" : "";
  const faltaConfira = p.palavras_chave.length < 5 ? "Informe pelo menos 5 palavras-chave"
    : p.bio.trim().length < 20 ? "Falta a bio" : p.projeto_atual.trim().length < 10 ? "Falta o projeto atual" : "";
  const faltaFim = perfilCompleto(p) ? "" : "Responda todas as perguntas";

  const lerLinks = async (ev: React.FormEvent) => {
    ev.preventDefault();
    setOcupado(true);
    let proximo: Perfil = { ...p, orcid: semOrcid ? "" : orcidOk, lattes_url: lattesOk };
    if (proximo.orcid) {
      try {
        const dados = await buscarOrcid(proximo.orcid);
        proximo = {
          ...proximo,
          bio: proximo.bio || dados.bio,
          palavras_chave: separarTemas([...proximo.palavras_chave, ...dados.palavras_chave].join(";")),
        };
      } catch { toast.info("Não conseguimos ler o ORCID agora. Preencha os campos a seguir."); }
    }
    setP(proximo); setOcupado(false); setEtapa(1);
  };

  const incluir = () => {
    mudar("palavras_chave", separarTemas([...p.palavras_chave, nova].join(";")));
    setNova("");
  };

  const concluir = async (ev: React.FormEvent) => {
    ev.preventDefault();
    setOcupado(true);
    try {
      await salvarPerfil(user.id, { ...p, concluido_em: new Date().toISOString() });
      await cache.invalidateQueries({ queryKey: ["operon-perfil", user.id] });
      navigate("/editais");
    } catch { toast.error("Não foi possível salvar o perfil. Tente novamente."); }
    finally { setOcupado(false); }
  };

  const apagar = async () => {
    if (!window.confirm("Apagar o seu perfil? Esta ação não pode ser desfeita.")) return;
    try {
      await apagarPerfil(user.id);
      await cache.invalidateQueries({ queryKey: ["operon-perfil", user.id] });
      setEtapa(0);
      toast.success("Perfil apagado.");
    } catch { toast.error("Não foi possível apagar o perfil."); }
  };

  const rodape = (falta: string, rotulo: string, voltar?: () => void) =>
    <div className="flex flex-wrap items-center justify-between gap-3">
      {voltar ? <Button type="button" variant="ghost" onClick={voltar}>Voltar</Button> : <span />}
      <div className="flex flex-wrap items-center gap-3">
        {falta && <span className="text-sm text-muted-foreground" role="status">{falta}</span>}
        <Button type="submit" disabled={!!falta || ocupado}>{rotulo}</Button>
      </div>
    </div>;

  return <div className="max-w-3xl space-y-5">
    <ol aria-label="Etapas do perfil" className="flex gap-2 text-sm">
      {ETAPAS.map((nome, i) => <li key={nome} aria-current={i === etapa ? "step" : undefined}
        className={`flex-1 border-t-4 pt-2 ${i <= etapa ? "border-primary text-primary font-semibold" : "border-border text-muted-foreground"}`}>{i + 1}. {nome}</li>)}
    </ol>

    <div className="space-y-1">
      <h1 className="text-2xl md:text-3xl font-bold font-heading">{["Primeiro, conte quem é você", "Está certo?", "Só mais cinco respostas"][etapa]}</h1>
      <p className="text-muted-foreground">{[
        "Informe seu ORCID e seu Lattes. O perfil orienta as sugestões de editais.",
        "Corrija o que precisar. As palavras-chave são o que busca os editais.",
        "São regras que aparecem nos editais. Confirme sempre no texto oficial.",
      ][etapa]}</p>
    </div>

    {etapa === 0 && <form onSubmit={lerLinks} className="space-y-4">
      <Card className="rounded-xl"><CardContent className="p-4 md:p-5 space-y-4">
        <div className="space-y-2">
          <Label htmlFor="orcid">ORCID</Label>
          <Input id="orcid" value={orcid} onChange={ev => { setOrcid(ev.target.value); setSemOrcid(false); }} placeholder="0000-0000-0000-0000" />
          <Label className="flex items-center gap-2 font-normal"><Checkbox checked={semOrcid} onCheckedChange={v => setSemOrcid(v === true)} />Ainda não tenho ORCID</Label>
        </div>
        <div className="space-y-2">
          <Label htmlFor="lattes">Link do Currículo Lattes (opcional)</Label>
          <Input id="lattes" value={lattes} onChange={ev => setLattes(ev.target.value)} placeholder="http://lattes.cnpq.br/0000000000000000" />
          <p className="text-sm text-muted-foreground">Guardamos o link. O conteúdo do Lattes não é lido automaticamente.</p>
        </div>
      </CardContent></Card>
      <Label className="flex items-start gap-3 font-normal leading-snug">
        <Checkbox checked={p.consentimento_lgpd} onCheckedChange={v => mudar("consentimento_lgpd", v === true)} />
        Estes dados são meus e autorizo o uso no meu perfil, inclusive a leitura dos dados públicos do ORCID. Posso apagar o perfil quando quiser.
      </Label>
      {rodape(faltaLinks, ocupado ? "Lendo..." : "Montar meu perfil")}
    </form>}

    {etapa === 1 && <form onSubmit={ev => { ev.preventDefault(); if (!faltaConfira) setEtapa(2); }} className="space-y-4">
      <Card className="rounded-xl"><CardContent className="p-4 md:p-5 space-y-4">
        <div className="space-y-2"><Label htmlFor="bio">Sua bio em uma frase ou duas</Label><Textarea id="bio" value={p.bio} onChange={ev => mudar("bio", ev.target.value)} /></div>
        <div className="space-y-2">
          <Label htmlFor="nova">Palavras-chave ({p.palavras_chave.length} informadas, mínimo 5)</Label>
          <div className="flex flex-wrap gap-2">{p.palavras_chave.map(t => <Button key={t} type="button" variant="secondary" size="sm" aria-label={`Remover ${t}`} onClick={() => mudar("palavras_chave", p.palavras_chave.filter(x => x !== t))}>{t} ×</Button>)}</div>
          <div className="flex gap-2">
            <Input id="nova" value={nova} placeholder="Ex.: biofertilizantes" onChange={ev => setNova(ev.target.value)} onKeyDown={ev => { if (ev.key === "Enter") { ev.preventDefault(); incluir(); } }} />
            <Button type="button" variant="outline" onClick={incluir}>Incluir</Button>
          </div>
        </div>
        <div className="space-y-2"><Label htmlFor="hoje">Projeto ou tema atual</Label><Input id="hoje" value={p.projeto_atual} onChange={ev => mudar("projeto_atual", ev.target.value)} placeholder="Escreva em uma frase" /></div>
      </CardContent></Card>
      {rodape(faltaConfira, "Confirmar e continuar", () => setEtapa(0))}
    </form>}

    {etapa === 2 && <form onSubmit={concluir} className="space-y-4">
      <Card className="rounded-xl"><CardContent className="p-4 md:p-5 space-y-5">
        <Opcoes titulo="Qual é o seu vínculo hoje?" ajuda="Muitas chamadas pedem vínculo formal com a instituição." opcoes={["CLT", "Servidor público", "Bolsista", "Aposentado", "Sem vínculo"]} valor={p.vinculo ? [p.vinculo] : []} mudar={v => mudar("vinculo", v[0] ?? "")} />
        <Opcoes titulo="Que tipo de instituição é a sua?" ajuda="Algumas chamadas não aceitam instituição com fins lucrativos." opcoes={["Pública", "Privada sem fins lucrativos", "Privada com fins lucrativos", "Não sei"]} valor={p.instituicao_tipo ? [p.instituicao_tipo] : []} mudar={v => mudar("instituicao_tipo", v[0] ?? "")} />
        <Opcoes titulo="Você orienta na pós-graduação?" ajuda="Marque os níveis em que orienta." opcoes={["Mestrado", "Doutorado", "Não oriento"]} varias exclusiva="Não oriento" valor={p.orientacao} mudar={v => mudar("orientacao", v)} />
        <Opcoes titulo="O que você procura?" ajuda="Pode marcar mais de uma opção." opcoes={["Recursos para projeto", "Bolsas", "Parceria internacional", "Inovação com empresa"]} varias valor={p.procura} mudar={v => mudar("procura", v)} />
        <div className="space-y-2"><Label htmlFor="mun">Em que município e estado você mora?</Label><Input id="mun" value={p.municipio} onChange={ev => mudar("municipio", ev.target.value)} placeholder="Município, UF" /></div>
      </CardContent></Card>
      {rodape(faltaFim, ocupado ? "Salvando..." : "Ver meus editais", () => setEtapa(1))}
    </form>}

    {consulta.data && <Button type="button" variant="link" className="px-0 text-destructive" onClick={apagar}>Apagar meu perfil</Button>}
  </div>;
}
