import Link from "next/link";

export default function NotFound() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-6 py-16 text-center">
      <div className="max-w-md">
        <p className="mb-2 text-sm font-bold uppercase tracking-widest text-primary">
          Erro 404
        </p>
        <h1 className="mb-3 text-3xl font-bold text-on-surface">
          Página não encontrada
        </h1>
        <p className="mb-8 text-on-surface-variant">
          O endereço pode estar incorreto ou a página não está disponível.
        </p>
        <Link
          href="/login"
          className="inline-flex min-h-11 items-center justify-center rounded-lg bg-primary-container px-5 py-3 font-semibold text-on-primary hover:bg-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          Ir para o login
        </Link>
      </div>
    </main>
  );
}
