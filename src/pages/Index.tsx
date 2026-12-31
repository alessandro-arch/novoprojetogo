import { useState } from "react";
import DemonstrationForm from "@/components/landing/DemonstrationForm";
import "@/components/landing/landing.css";
import { Link } from "react-router-dom";
import { ArrowDown, ArrowRight, BarChart3, FileText, Headphones, Radar, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import Footer from "@/components/landing/Footer";

const DEMO = "#demonstracao";
const MODULOS = [
  { id: "encontrar", nome: "Operon Fomento", descricao: "Encontrar e acompanhar editais de fomento", icon: Radar },
  { id: "gerir", nome: "ProjetoGO Gestão", descricao: "Acompanhar captação e projetos aprovados", icon: BarChart3 },
  { id: "publicar", nome: "ProjetoGO Editais", descricao: "Publicar editais próprios e avaliar propostas", icon: FileText },
  { id: "atender", nome: "Service Desk", descricao: "Atender solicitações acadêmicas e administrativas", icon: Headphones, adicional: true },
];

const Modulo = ({ id, nome, titulo, textos, acao, para, icon: Icon, previsto, onDemo, destaque = false }: {
  id: string; nome: string; titulo: string; textos: string[]; acao: string; para: string;
  icon: LucideIcon; previsto?: string; destaque?: boolean; onDemo: (module: string) => void;
}) => (
  <section id={id} aria-labelledby={`${id}-titulo`} className={`scroll-mt-6 ${destaque ? "bg-muted/40" : "bg-background"}`}>
    <div className="container mx-auto max-w-6xl px-6 py-12 md:py-16 grid gap-6 md:grid-cols-2 md:gap-16">
      <div>
        <div className="flex items-center gap-3 text-primary"><Icon className="h-5 w-5" aria-hidden="true" /><p className="font-semibold">{nome}</p></div>
        <h2 id={`${id}-titulo`} className="mt-3 text-2xl md:text-3xl font-bold font-heading text-foreground leading-tight">{titulo}</h2>
      </div>
      <div className="space-y-4">
        {textos.map(t => <p key={t} className="text-muted-foreground leading-relaxed">{t}</p>)}
        {previsto && <p className="rounded-xl border border-border px-4 py-3 text-sm text-muted-foreground">{previsto}</p>}
        <Button asChild variant="outline" className="min-h-11 h-auto py-3 whitespace-normal text-left"><a href={DEMO} onClick={() => onDemo(nome.startsWith("Service Desk") ? "Service Desk" : nome)}>Ver em uma demonstração<ArrowRight className="ml-2 h-4 w-4 shrink-0" aria-hidden="true" /></a></Button>
        <div><Link to={para} className="inline-flex min-h-11 items-center text-sm text-muted-foreground underline underline-offset-4">Já tenho acesso</Link></div>
      </div>
    </div>
  </section>
);

const Index = () => {
  const [selectedModule, setSelectedModule] = useState("");
  return (
  <div className="landing-page min-h-screen bg-background flex flex-col">
    <header className="container mx-auto max-w-6xl px-6 py-4 flex items-center justify-between gap-4">
      <div className="flex items-center gap-2.5"><FileText className="h-5 w-5 text-primary" aria-hidden="true" /><strong className="text-lg font-heading text-foreground">ProjetoGO</strong></div>
      <nav aria-label="Principal" className="flex items-center gap-4 sm:gap-6 text-sm">
        <a href="#modulos" className="py-3 text-muted-foreground hover:text-foreground">Módulos</a>
        <Button asChild variant="outline" className="min-h-11"><Link to="/login">Entrar</Link></Button>
      </nav>
    </header>
    <main className="flex-1">
      <section aria-labelledby="inicio-titulo">
        <div className="container mx-auto max-w-4xl px-6 pt-12 pb-10 md:pt-20 md:pb-14 text-center">
          <p className="mb-5 text-xs font-semibold tracking-widest uppercase text-primary">Uma solução InnovaGO</p>
          <h1 id="inicio-titulo" className="text-4xl md:text-5xl lg:text-6xl font-extrabold font-heading text-foreground leading-tight">
            Do edital certo ao <span className="text-primary">projeto bem gerido</span>
          </h1>
          <p className="mt-6 text-lg md:text-xl text-muted-foreground leading-relaxed max-w-3xl mx-auto">Sua instituição acompanha chamadas da FAPES, do CNPq, da CAPES e da Finep, publica editais próprios e controla bolsas, rubricas e prazos dos projetos aprovados.</p>
          <div className="mt-8 flex flex-col sm:flex-row gap-3 justify-center">
            <Button asChild variant="dark" size="lg" className="text-base min-h-12 px-7"><a href={DEMO}>Agendar demonstração</a></Button>
            <Button asChild variant="outline" size="lg" className="text-base min-h-12 px-7"><a href="#modulos">Conhecer os módulos<ArrowDown className="ml-2 h-4 w-4" aria-hidden="true" /></a></Button>
          </div>
        </div>
      </section>
      <section id="modulos" aria-labelledby="modulos-titulo" className="container mx-auto max-w-6xl px-6 pb-12 md:pb-16 scroll-mt-6">
        <h2 id="modulos-titulo" className="text-center text-sm font-semibold text-muted-foreground mb-5">Escolha os módulos de que sua instituição precisa</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {MODULOS.map(({ id, nome, descricao, icon: Icon, adicional }) => <a key={id} href={`#${id}`} className="group rounded-xl border border-border bg-card p-5 text-left transition-colors hover:border-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2">
            <div className="flex items-center justify-between gap-2 mb-4"><Icon className="h-6 w-6 text-primary" aria-hidden="true" />{adicional && <span className="rounded-full bg-muted px-2 py-1 text-xs font-medium text-muted-foreground">Adicional</span>}</div>
            <h3 className="font-heading font-bold text-foreground">{nome}</h3>
            <p className="mt-2 text-sm text-muted-foreground leading-relaxed">{descricao}</p>
            <ArrowDown className="mt-4 h-4 w-4 text-primary" aria-hidden="true" />
          </a>)}
        </div>
      </section>
      <Modulo onDemo={setSelectedModule} id="encontrar" nome="Operon Fomento" icon={Radar} destaque titulo="Encontre o edital certo e acompanhe cada mudança" acao="Acessar Operon Fomento" para="/editais"
        textos={[
          "O radar de editais do ProjetoGO reúne chamadas da FAPES, do CNPq, da CAPES e da Finep, com prazos, documentos oficiais, erratas e resultados conferidos pela curadoria humana.",
          "O pesquisador segue os editais de interesse e acompanha as atualizações, com avisos por e-mail e Telegram opcional.",
        ]} previsto="Previsto: apoio à redação do pré-projeto." />
      <Modulo onDemo={setSelectedModule} id="gerir" nome="ProjetoGO Gestão" icon={BarChart3} titulo="Acompanhe a captação depois da aprovação" acao="Acessar ProjetoGO Gestão" para="/fomento/login"
        textos={[
          "A instituição acompanha projetos aprovados, de agências de fomento a parcerias privadas. Projetos, bolsistas, rubricas, equipes e vigências ficam organizados no mesmo lugar.",
          "A leitura de termos de outorga tem apoio de IA, e os indicadores mostram a captação por pesquisador, programa, área e financiador.",
        ]} />
      <Modulo onDemo={setSelectedModule} id="publicar" nome="ProjetoGO Editais" icon={FileText} destaque titulo="Publique seus editais e organize as propostas" acao="Acessar ProjetoGO Editais" para="/login"
        textos={[
          "Para universidades, empresas e agências de fomento que publicam os próprios editais. A organização recebe propostas, distribui avaliações e acompanha a prestação de contas.",
          "Enquanto o Operon encontra chamadas externas, o ProjetoGO Editais organiza o processo seletivo da sua instituição.",
        ]} />
      <Modulo onDemo={setSelectedModule} id="atender" nome="Service Desk · módulo adicional" icon={Headphones} titulo="Atenda solicitações acadêmicas com protocolo e responsável" acao="Acessar Service Desk" para="/servicedesk/login"
        textos={[
          "A central digital de solicitações acadêmicas e administrativas. Cada pedido tem protocolo, etapas, grupo responsável e histórico, do recebimento à conclusão.",
          "Hoje, o módulo libera o acesso VPN ao Portal de Periódicos CAPES.",
        ]} />
      <section id="demonstracao" aria-labelledby="demonstracao-titulo" className="container mx-auto max-w-3xl px-6 py-14 md:py-20 text-center">
        <h2 id="demonstracao-titulo" className="text-2xl md:text-3xl font-bold font-heading text-foreground">Conheça os módulos para sua instituição</h2>
        <p className="mt-4 mb-7 text-muted-foreground leading-relaxed">Veja como o ProjetoGO pode apoiar a busca por oportunidades, os editais próprios e a gestão dos projetos aprovados.</p>
        <DemonstrationForm selectedModule={selectedModule} />
      </section>
    </main>
    <Footer />
  </div>
);
};

export default Index;
