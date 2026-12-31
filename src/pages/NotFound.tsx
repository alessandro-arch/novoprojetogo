import { Helmet } from "react-helmet-async";

const NotFound = () => {



  return (
    <div className="flex min-h-screen items-center justify-center bg-muted">
      <Helmet><meta name="robots" content="noindex, follow" /><title>Página não encontrada | ProjetoGO</title></Helmet>
      <div className="text-center">
        <h1 className="mb-4 text-4xl font-bold">404</h1>
        <p className="mb-4 text-xl text-muted-foreground">Página não encontrada</p>
        <a href="/" className="text-primary underline hover:text-primary/90">
          Voltar à página inicial
        </a>
      </div>
    </div>
  );
};

export default NotFound;
