import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import Footer from "@/components/landing/Footer";

const DEMO = "mailto:contato@innovago.app?subject=Demonstra%C3%A7%C3%A3o%20do%20ProjetoGO";

const Modulo = ({ id, nome, titulo, textos, acao, para }: {
  id: string; nome: string; titulo: string; textos: string[]; acao: string; para: string;
}) => (
  <section id={id} aria-labelledby={`${id}-titulo`} className="container mx-auto max-w-5xl px-6 py-12 md:py-16 grid gap-6 md:grid-cols-2 md:gap-16">
    <div>
      <p className="font-semibold text-primary">{nome}</p>
      <h2 id={`${id}-titulo`} className="mt-1 text-2xl md:text-3xl font-bold font-heading text-foreground">{titulo}</h2>
    </div>
    <div className="space-y-4">
      {textos.map(t => <p key={t} className="text-muted-foreground leading-relaxed">{t}</p>)}
      <Button asChild variant="outline" className="min-h-11"><Link to={para}>{acao}</Link></Button>
    </div>
  </section>
);

const Index = () => (
  <div className="min-h-screen bg-background flex flex-col">
    <header className="container mx-auto max-w-5xl px-6 py-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
      <strong className="text-lg font-heading text-foreground">ProjetoGO</strong>
      <nav aria-label="Principal" className="flex flex-wrap items-center gap-x-5 text-sm">
        <a href="#encontrar" className="py-3 text-muted-foreground hover:text-foreground">Encontrar editais</a>
        <a href="#gerir" className="py-3 text-muted-foreground hover:text-foreground">Gerir projetos</a>
        <Link to="/login" className="py-3 font-semibold text-foreground">Entrar</Link>
      </nav>
    </header>
    <main className="flex-1">
      <section className="bg-background">
        <div className="container mx-auto max-w-3xl px-6 py-16 md:py-24 text-center">
          <h1 className="text-4xl md:text-5xl lg:text-6xl font-extrabold font-heading text-foreground leading-tight">
            Do edital certo ao <span className="text-primary">projeto bem gerido</span>
          </h1>
          <p className="mt-6 text-lg md:text-xl text-muted-foreground leading-relaxed max-w-2xl mx-auto">Pesquisadores acompanham os editais abertos. A instituição acompanha cada projeto aprovado.</p>
          <div className="mt-10 flex flex-col sm:flex-row gap-4 justify-center">
            <Button asChild variant="dark" size="lg" className="text-base px-8 py-6"><a href={DEMO}>Agendar demonstração</a></Button>
            <Button asChild variant="outline" size="lg" className="text-base px-8 py-6"><Link to="/editais">Sou pesquisador</Link></Button>
          </div>
        </div>
      </section>
      <Modulo id="encontrar" nome="Operon Fomento" titulo="Encontre o edital certo" acao="Ver editais" para="/editais"
        textos={[
          "Editais da FAPES, do CNPq, da CAPES e da Finep, com prazos e documentos oficiais, conferidos pela curadoria antes de publicar.",
          "Siga um edital e acompanhe o que muda, também pelo Telegram.",
        ]} />
      <Modulo id="gerir" nome="ProjetoGO Gestão" titulo="Acompanhe o projeto depois da aprovação" acao="Acessar Gestão" para="/fomento/login"
        textos={[
          "Projetos, bolsistas, rubricas e parcerias no mesmo lugar.",
          "Leitura de termos de outorga com apoio de IA e acompanhamento de vigências.",
        ]} />
      <section aria-labelledby="desk-titulo" className="bg-muted/40">
        <div className="container mx-auto max-w-5xl px-6 py-10 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <h2 id="desk-titulo" className="text-xl font-bold font-heading text-foreground">Precisa atender alunos e professores também?</h2>
            <p className="mt-1 text-muted-foreground">O Service Desk é um módulo adicional para receber e acompanhar solicitações acadêmicas.</p>
          </div>
          <Button asChild variant="outline" className="min-h-11"><Link to="/servicedesk/login">Acessar Service Desk</Link></Button>
        </div>
      </section>
    </main>
    <Footer />
  </div>
);

export default Index;
