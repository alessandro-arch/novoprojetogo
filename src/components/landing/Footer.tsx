import { Link } from "react-router-dom";
import { FileText, Mail, Globe } from "lucide-react";

const Footer = () => (
  <footer className="bg-foreground text-background">
    <div className="container mx-auto max-w-6xl px-6 pt-12 pb-7">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8 mb-10">
        <div>
          <div className="flex items-center gap-2.5 mb-3"><FileText className="w-5 h-5" aria-hidden="true" /><span className="text-lg font-bold font-heading">ProjetoGO</span></div>
          <p className="text-sm leading-relaxed opacity-80">Do edital certo ao projeto bem gerido. Radar de oportunidades, editais próprios, gestão e atendimento institucional.</p>
          <p className="mt-4 text-xs font-semibold uppercase tracking-wider">Uma solução InnovaGO</p>
        </div>
        <nav aria-label="Módulos no rodapé">
          <h2 className="text-sm font-semibold mb-3">Módulos</h2>
          <ul className="text-sm">
            <li><Link className="inline-flex min-h-11 items-center underline-offset-4 hover:underline" to="/editais">Operon Fomento</Link></li>
            <li><Link className="inline-flex min-h-11 items-center underline-offset-4 hover:underline" to="/fomento/login">ProjetoGO Gestão</Link></li>
            <li><Link className="inline-flex min-h-11 items-center underline-offset-4 hover:underline" to="/login">ProjetoGO Editais</Link></li>
            <li><Link className="inline-flex min-h-11 items-center underline-offset-4 hover:underline" to="/servicedesk/login">Service Desk · adicional</Link></li>
          </ul>
        </nav>
        <nav aria-label="Acessos no rodapé">
          <h2 className="text-sm font-semibold mb-3">Acessos</h2>
          <ul className="text-sm">
            <li><Link className="inline-flex min-h-11 items-center underline-offset-4 hover:underline" to="/login">Acessar Portal</Link></li>
            <li><Link className="inline-flex min-h-11 items-center underline-offset-4 hover:underline" to="/register">Criar conta no ProjetoGO Editais</Link></li>
            <li><Link className="inline-flex min-h-11 items-center underline-offset-4 hover:underline" to="/login?role=admin">Acesso Administrativo</Link></li>
          </ul>
        </nav>
        <div>
          <h2 className="text-sm font-semibold mb-3">Contato</h2>
          <ul className="text-sm">
            <li><a href="mailto:contato@innovago.app" className="flex min-h-11 items-center gap-2 break-all underline-offset-4 hover:underline"><Mail className="w-4 h-4 shrink-0" aria-hidden="true" />contato@innovago.app</a></li>
            <li><a href="https://www.innovago.app" target="_blank" rel="noopener noreferrer" className="flex min-h-11 items-center gap-2 underline-offset-4 hover:underline"><Globe className="w-4 h-4 shrink-0" aria-hidden="true" />www.innovago.app<span className="sr-only"> (abre em nova aba)</span></a></li>
          </ul>
        </div>
      </div>
      <div className="border-t border-current/20 pt-6 text-xs opacity-80"><p>© {new Date().getFullYear()} ProjetoGO. Todos os direitos reservados.</p></div>
    </div>
  </footer>
);

export default Footer;
