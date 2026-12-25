import { Link, useSearchParams } from "react-router-dom";
import { ArrowLeft, FileText, FlaskConical } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import CuradoriaPrevia from "@/components/operon/v21/CuradoriaPrevia";
import CatalogoPrevia from "@/components/operon/v21/CatalogoPrevia";
import PropostasElegibilidade from "@/components/operon/v21/PropostasElegibilidade";
import FichaPropostas from "@/components/operon/v21/FichaPropostas";

export default function PreviaV21Page() {
  const [params, setParams] = useSearchParams();
  const pedida = params.get("aba");
  const aba = pedida === "catalogo" || pedida === "propostas" || pedida === "curadoria" ? pedida : "ficha";
  return <div className="min-h-screen bg-background">
    <header className="border-b border-border bg-card">
      <div className="container mx-auto flex flex-wrap items-center justify-between gap-3 px-4 py-4">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg gradient-primary"><FileText className="h-5 w-5 text-primary-foreground" aria-hidden="true" /></div>
          <div><h1 className="text-lg font-bold font-heading text-foreground">Operon Editais</h1><p className="text-xs text-muted-foreground">Prévia do contrato de dados v2.2</p></div>
        </div>
        <Button asChild variant="ghost" size="sm"><Link to="/editais/curadoria"><ArrowLeft className="mr-1 h-4 w-4" aria-hidden="true" /> Voltar à curadoria</Link></Button>
      </div>
    </header>
    <main className="container mx-auto space-y-6 px-4 py-6">
      <div role="note" className="flex gap-3 rounded-xl border border-info/40 bg-info-light p-4 text-sm text-foreground">
        <FlaskConical className="mt-0.5 h-5 w-5 shrink-0 text-info" aria-hidden="true" />
        {aba === "ficha"
          ? <p><span className="font-semibold">Ficha real com as propostas vigentes do Hermes, somente leitura.</span> Ao abrir um rascunho, de qualquer fonte, as propostas aparecem com evidência e status. Usar uma sugestão não aprova, não grava e não publica: fica só nesta tela.</p>
          : aba === "propostas"
          ? <p><span className="font-semibold">Propostas reais do Hermes, somente leitura.</span> Esta aba consulta as classificações de elegibilidade e as contrapartidas estruturadas reais que aguardam revisão, com documentos e histórico. As suas decisões ficam só nesta sessão: nada é gravado, nenhuma ficha muda e nada é publicado, porque a matriz definitiva depende da migração, que só é executada com a sua aprovação.</p>
          : <p><span className="font-semibold">Prévia para avaliação, com dados de exemplo.</span> Estas duas abas não leem nem gravam nada no banco. As tabelas novas ainda não existem em produção: dependem da migração, que só é executada com a sua aprovação. A curadoria e o portal atuais continuam como estão.</p>}
      </div>
      <Tabs value={aba} onValueChange={v => setParams({ aba: v })}>
        <TabsList className="h-auto flex-wrap justify-start"><TabsTrigger value="ficha">Ficha com propostas</TabsTrigger><TabsTrigger value="curadoria">Curadoria (exemplo)</TabsTrigger><TabsTrigger value="catalogo">Catálogo do usuário (exemplo)</TabsTrigger><TabsTrigger value="propostas">Propostas do Hermes</TabsTrigger></TabsList>
        <TabsContent value="ficha" className="mt-4"><FichaPropostas /></TabsContent>
        <TabsContent value="curadoria" className="mt-4"><CuradoriaPrevia /></TabsContent>
        <TabsContent value="catalogo" className="mt-4"><CatalogoPrevia /></TabsContent>
        <TabsContent value="propostas" className="mt-4"><PropostasElegibilidade /></TabsContent>
      </Tabs>
    </main>
  </div>;
}
