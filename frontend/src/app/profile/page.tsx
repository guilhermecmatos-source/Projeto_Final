"use client";

import AppShell from "@/components/layout/AppShell";
import Icon from "@/components/ui/Icon";
import PageHeader from "@/components/ui/PageHeader";
import { useAuth } from "@/hooks/useAuth";
import ThemeSwitcher from "@/components/theme/ThemeSwitcher";
import { PASSWORD_HINT, PASSWORD_MIN_LENGTH } from "@/lib/validators";

// Perfil sem encenação: mostra só o usuário real da sessão.
// (Antes dava para criar "perfis locais" e trocar de papel na tela,
// o que fingia um acesso que a conta não tinha.)

export default function ProfilePage() {
  const { user } = useAuth(false);

  return (
    <AppShell headerTitle="Meu Perfil">
      <PageHeader title="Meu Perfil" subtitle="Seus dados de acesso na plataforma." />

      {user ? (
        <div className="mb-6 raised-card p-4">
          <p className="text-label-md text-on-surface-variant">Usuário conectado</p>
          <p className="text-headline-sm font-bold">{user.name}</p>
          <p className="text-sm text-on-surface-variant">
            {user.email} • {user.role}
          </p>
        </div>
      ) : (
        <p className="mb-6 text-on-surface-variant">Carregando seu perfil…</p>
      )}

      <div className="mb-6 raised-card max-w-md p-6">
        <h3 className="mb-2 text-headline-sm font-bold">Trocar senha</h3>
        <p className="mb-4 flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-300">
          <Icon name="info" className="mt-0.5 shrink-0 text-sm" />
          <span>
            Ainda não disponível: a troca de senha pelo próprio usuário ainda não existe no
            sistema. Peça a um administrador se precisar trocar. Quando existir, a senha nova
            vai precisar ser forte: {PASSWORD_HINT.charAt(0).toLowerCase()}
            {PASSWORD_HINT.slice(1)}
          </span>
        </p>
        <div className="space-y-3 opacity-60">
          <input type="password" disabled placeholder="Senha atual" autoComplete="current-password" className="input-fleet w-full" />
          <input
            type="password"
            disabled
            placeholder="Nova senha (mínimo 10 caracteres, com maiúscula, minúscula e número)"
            autoComplete="new-password"
            minLength={PASSWORD_MIN_LENGTH}
            className="input-fleet w-full"
          />
          <button type="button" disabled className="btn-primary w-full justify-center opacity-60">
            Trocar senha — ainda não disponível
          </button>
        </div>
      </div>

      <div className="raised-card max-w-md p-6">
        <h3 className="mb-4 text-headline-sm font-bold">Acessibilidade</h3>
        <ThemeSwitcher />
      </div>
    </AppShell>
  );
}
