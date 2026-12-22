"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import AuthHero from "@/components/auth/AuthHero";
import { authApi } from "@/services/api";
import { PASSWORD_HINT, PASSWORD_MIN_LENGTH, validatePassword } from "@/lib/validators";

export default function RegisterPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const bgImage = "/images/login-bg.jpg";

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    setSuccess("");
    const form = new FormData(e.currentTarget);
    const password = String(form.get("password") ?? "");
    const check = validatePassword(password);
    if (!check.valid) {
      setError(check.message ?? PASSWORD_HINT);
      return;
    }
    setLoading(true);
    try {
      await authApi.register(
        String(form.get("name")),
        String(form.get("email")),
        password,
        String(form.get("role") ?? "solicitante")
      );
      // Cadastro entra como pendente: só libera depois da aprovação do administrador.
      setSuccess("Cadastro enviado! Aguarde a aprovação do administrador para entrar.");
      setTimeout(() => router.push("/login"), 2500);
    } catch (err: unknown) {
      setError(
        (err as { response?: { data?: { error?: string } } })?.response?.data?.error ||
          "Não foi possível criar a conta."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <main 
      className="flex min-h-screen bg-black"
      style={{
        backgroundImage: `linear-gradient(to right, rgba(0,0,0,0.85) 30%, rgba(0,0,0,0.3) 100%), url(${bgImage})`,
        backgroundSize: "cover",
        backgroundPosition: "center",
      }}
    >
      <AuthHero />

      <section className="flex w-full flex-col items-center justify-center p-4 md:p-8 lg:w-1/2 relative z-10">
        <div className="w-full max-w-[400px] rounded-3xl border border-outline-variant/20 bg-[#0c132b]/95 backdrop-blur-md p-10 shadow-2xl">
          <header className="mb-8 text-center">
            <h2 className="mb-2 text-2xl font-black text-white tracking-wide">Crie conta</h2>
            <p className="text-[10px] font-medium text-slate-400">
              Solicite acesso como Motorista ou Solicitante. Gestor e Administrador só são criados por um administrador.
            </p>
          </header>

          {error && (
            <div role="alert" className="mb-4 rounded-lg bg-error/20 border border-error/50 p-3 text-[11px] font-medium text-error">
              {error}
            </div>
          )}

          {success && (
            <div role="status" className="mb-4 rounded-lg bg-green-500/15 border border-green-500/40 p-3 text-[11px] font-medium text-green-300">
              {success}
            </div>
          )}

          <form className="space-y-4" onSubmit={handleSubmit}>
            <div>
              <label className="mb-1.5 block text-[9px] font-bold uppercase tracking-widest text-slate-500">Nome Completo</label>
              <input 
                name="name" 
                className="w-full rounded-xl bg-[#0F172A] border border-outline-variant/30 px-4 py-3 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-blue-500/50 transition" 
                placeholder="Ex: Amanda Silveira ou Julian" 
                required 
              />
            </div>
            <div>
              <label className="mb-1.5 block text-[9px] font-bold uppercase tracking-widest text-slate-500">Email Corporativo</label>
              <input 
                name="email" 
                type="email" 
                className="w-full rounded-xl bg-[#0F172A] border border-outline-variant/30 px-4 py-3 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-blue-500/50 transition" 
                placeholder="seu@email.com.br" 
                required 
              />
            </div>
            <div>
              <label className="mb-1.5 block text-[9px] font-bold uppercase tracking-widest text-slate-500">Cargo solicitado</label>
              <select 
                name="role" 
                className="w-full rounded-xl bg-[#0F172A] border border-outline-variant/30 px-4 py-3 text-xs text-white focus:outline-none focus:border-blue-500/50 transition appearance-none" 
                defaultValue="solicitante"
              >
                <option value="motorista">Motorista</option>
                <option value="solicitante">Solicitante</option>
              </select>
            </div>
            <div>
              <label className="mb-1.5 block text-[9px] font-bold uppercase tracking-widest text-slate-500">Senha de Acesso</label>
              <input 
                name="password" 
                type="password" 
                className="w-full rounded-xl bg-[#0F172A] border border-outline-variant/30 px-4 py-3 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-blue-500/50 transition" 
                placeholder="Mínimo 10 caracteres, com maiúscula, minúscula e número" 
                minLength={PASSWORD_MIN_LENGTH}
                autoComplete="new-password" 
                required 
              />
              <p className="mt-1.5 text-[9px] text-slate-400">{PASSWORD_HINT}</p>
            </div>

            <div className="flex items-center gap-2 pt-1">
              <input
                type="checkbox"
                required
                className="rounded border-outline-variant/30 bg-[#0F172A] text-blue-500 focus:ring-0 w-3 h-3 cursor-pointer"
              />
              <span className="text-[9px] font-medium text-white">Aceito os Termos de Uso e LGPD da FleetAI</span>
            </div>

            <div className="bg-[#FCA311]/10 border border-[#FCA311]/30 rounded-lg p-3 my-4">
              <p className="text-[8px] font-bold text-[#FCA311] leading-relaxed">
                ■ Nota: Seu cadastro será enviado para o Administrador do sistema para aprovação do perfil rbac antes do acesso ser liberado.
              </p>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="mt-4 w-full rounded-full bg-[#6c1628] hover:bg-[#841E34] py-3.5 text-[10px] font-black uppercase tracking-widest text-white transition shadow-lg shadow-red-900/20 disabled:opacity-50"
            >
              {loading ? "ENVIANDO..." : "SOLICITAR ENTRADA (ENVIAR AO ADM)"}
            </button>
            
            <div className="pt-2 text-center">
              <Link 
                href="/login" 
                className="text-[9px] font-bold uppercase tracking-widest text-slate-400 hover:text-white transition"
              >
                ← Voltar para Login
              </Link>
            </div>
          </form>
        </div>
      </section>
    </main>
  );
}
