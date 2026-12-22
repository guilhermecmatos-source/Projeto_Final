import Link from "next/link";
import Icon from "@/components/ui/Icon";

export default function NotFound() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-background px-4 text-center">
      <Icon name="search" className="text-5xl text-primary" />
      <h1 className="text-3xl font-black text-on-surface">Página não encontrada</h1>
      <p className="max-w-md text-sm text-on-surface-variant">
        O endereço que você acessou não existe ou foi movido. Confira o link ou volte para o painel principal.
      </p>
      <Link
        href="/dashboard"
        className="rounded-lg bg-primary px-5 py-2.5 text-sm font-bold text-on-primary transition hover:opacity-90"
      >
        Voltar ao painel
      </Link>
    </main>
  );
}
