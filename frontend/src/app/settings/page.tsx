"use client";

import { useEffect, useState } from "react";
import AppShell from "@/components/layout/AppShell";
import PageHeader from "@/components/ui/PageHeader";
import Icon from "@/components/ui/Icon";
import { usersApi } from "@/services/api";
import { normalizeRole } from "@/lib/permissions";
import { PASSWORD_HINT } from "@/lib/validators";

// Configurações sem encenação: o que o sistema ainda não salva de verdade
// fica desabilitado e sinalizado como "ainda não disponível".
// A única aba com dado real é Perfis (contagem vinda da API de usuários e
// matriz somente leitura, espelhando as permissões reais do sistema).

const PROFILES = [
  { id: "administrador", label: "Administrador", color: "bg-error", desc: "Acesso total à plataforma e configurações." },
  { id: "gestor", label: "Gestor", color: "bg-blue-500", desc: "Acesso a toda a operação diária e aprovações." },
  { id: "motorista", label: "Motorista", color: "bg-primary", desc: "Acesso restrito às viagens, abastecimento e inspeções dele." },
  { id: "solicitante", label: "Solicitante", color: "bg-green-500", desc: "Pode apenas solicitar viagens e ver o painel básico." },
] as const;

type ProfileId = (typeof PROFILES)[number]["id"];

// Espelha ROUTE_PERMISSIONS de src/lib/permissions.ts (somente leitura).
const MODULES: { label: string; allowed: ProfileId[] }[] = [
  { label: "Painel (Dashboard)", allowed: ["administrador", "gestor", "motorista", "solicitante"] },
  { label: "Viagens", allowed: ["administrador", "gestor", "motorista", "solicitante"] },
  { label: "Veículos e Motoristas", allowed: ["administrador", "gestor"] },
  { label: "Logística", allowed: ["administrador", "gestor", "motorista"] },
  { label: "Manutenção", allowed: ["administrador", "gestor"] },
  { label: "Abastecimento e Inspeções", allowed: ["administrador", "gestor", "motorista"] },
  { label: "Relatórios, BI e Inteligência", allowed: ["administrador", "gestor"] },
  { label: "Comercial / Financeiro", allowed: ["administrador"] },
  { label: "Usuários e Configurações", allowed: ["administrador"] },
];

const NOTIFICATIONS = [
  { label: "Alertas de risco (IA)", desc: "Avisos sobre possíveis falhas ou acidentes." },
  { label: "Relatórios semanais", desc: "Resumo de desempenho da frota via e-mail." },
  { label: "Alarme de desvio de rota", desc: "Avisa gestores se houver desvio de rota." },
];

const INTEGRATIONS = [
  { id: "sap", title: "ERP SAP", icon: "account_tree" },
  { id: "omnilink", title: "Telemetria (rastreador)", icon: "router" },
  { id: "repom", title: "Cartões de abastecimento", icon: "credit_card" },
  { id: "webhook", title: "Webhooks", icon: "webhook" },
];

function UnavailableNote({ children }: { children: React.ReactNode }) {
  return (
    <p className="flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-300">
      <Icon name="info" className="mt-0.5 shrink-0 text-sm" />
      <span>{children}</span>
    </p>
  );
}

export default function SettingsPage() {
  const [activeTab, setActiveTab] = useState("notificacoes");
  const [selectedProfile, setSelectedProfile] = useState<ProfileId>("administrador");
  const [counts, setCounts] = useState<Record<string, number> | null>(null);
  const [countsError, setCountsError] = useState(false);

  useEffect(() => {
    usersApi
      .list()
      .then((res) => {
        const users = Array.isArray(res.data) ? res.data : [];
        const next: Record<string, number> = {};
        for (const u of users as { role?: string }[]) {
          const role = normalizeRole(u.role);
          next[role] = (next[role] ?? 0) + 1;
        }
        setCounts(next);
      })
      .catch(() => setCountsError(true));
  }, []);

  return (
    <AppShell>
      <PageHeader
        breadcrumb="PLATAFORMA"
        title="Configurações Globais"
        subtitle="Preferências da plataforma. O que ainda não funciona de verdade está sinalizado, sem fingir que salvou."
      />

      <div className="grid lg:grid-cols-4 gap-6">
        <div className="lg:col-span-1 space-y-2">
          {[
            { id: "notificacoes", icon: "notifications", label: "Notificações" },
            { id: "seguranca", icon: "security", label: "Segurança" },
            { id: "integracoes", icon: "api", label: "Integrações (API)" },
            { id: "perfis", icon: "admin_panel_settings", label: "Controle de Acessos e Perfis" },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-left transition font-bold text-sm ${
                activeTab === tab.id
                  ? "bg-primary text-on-primary shadow-lg"
                  : "text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface"
              }`}
            >
              <Icon name={tab.icon} /> {tab.label}
            </button>
          ))}
        </div>

        <div className="lg:col-span-3">
          <div className="raised-card p-6">
            {activeTab === "notificacoes" && (
              <div className="space-y-6">
                <div>
                  <h3 className="text-lg font-black text-on-surface mb-1">Canais de Notificação</h3>
                  <p className="text-sm text-on-surface-variant mb-6">
                    Como a plataforma envia alertas e avisos do sistema.
                  </p>
                </div>
                <UnavailableNote>
                  Ainda não disponível: as preferências de notificação ainda não são salvas no
                  sistema, por isso os botões abaixo estão desligados. Nada aqui é aplicado até
                  essa função existir de verdade.
                </UnavailableNote>
                <div className="space-y-4">
                  {NOTIFICATIONS.map((item) => (
                    <div
                      key={item.label}
                      className="flex items-start justify-between border border-outline-variant/20 rounded-xl p-4 bg-surface-container-high opacity-60"
                    >
                      <div>
                        <h4 className="text-sm font-bold text-on-surface">{item.label}</h4>
                        <p className="text-xs text-on-surface-variant mt-1">{item.desc}</p>
                        <p className="text-[10px] font-bold uppercase tracking-wider text-amber-400 mt-2">
                          Ainda não disponível
                        </p>
                      </div>
                      <label className="relative inline-flex items-center mt-1" aria-disabled="true">
                        <input type="checkbox" className="sr-only peer" checked={false} disabled readOnly />
                        <div className="w-11 h-6 bg-outline-variant/40 rounded-full after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5"></div>
                      </label>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {activeTab === "seguranca" && (
              <div className="space-y-6">
                <div>
                  <h3 className="text-lg font-black text-on-surface mb-1">Segurança de Acesso</h3>
                  <p className="text-sm text-on-surface-variant mb-6">
                    O que já vale hoje e o que ainda não existe.
                  </p>
                </div>
                <div className="bg-surface-container-high p-5 rounded-xl border border-outline-variant/20">
                  <div className="flex items-center gap-3 mb-2">
                    <Icon name="lock" className="text-primary text-2xl" />
                    <h4 className="text-sm font-bold text-on-surface">Senha forte no cadastro</h4>
                  </div>
                  <p className="text-xs text-on-surface-variant">
                    Contas novas já precisam de senha forte: {PASSWORD_HINT.charAt(0).toLowerCase()}
                    {PASSWORD_HINT.slice(1)}
                  </p>
                </div>
                <UnavailableNote>
                  Ainda não disponível: autenticação em 2 fatores (2FA), expiração automática de
                  senha e troca de senha pelo próprio usuário ainda não existem no sistema. Não
                  adianta ligar aqui porque nada seria aplicado.
                </UnavailableNote>
                <div className="space-y-1 opacity-60">
                  <label className="text-xs font-bold text-on-surface-variant uppercase tracking-wider">
                    Expiração de Senha (Dias) — ainda não disponível
                  </label>
                  <input type="number" disabled placeholder="—" className="input-fleet max-w-[200px] block" />
                </div>
              </div>
            )}

            {activeTab === "integracoes" && (
              <div className="space-y-6">
                <div>
                  <h3 className="text-lg font-black text-on-surface mb-1">Integrações de Frota</h3>
                  <p className="text-sm text-on-surface-variant mb-6">
                    Conexão com fornecedores e sistemas externos.
                  </p>
                </div>
                <UnavailableNote>
                  Ainda não disponível: nenhuma integração externa está conectada hoje. Quando
                  existir, a configuração e o teste de conexão aparecem aqui de verdade.
                </UnavailableNote>
                <div className="grid sm:grid-cols-2 gap-4">
                  {INTEGRATIONS.map((api) => (
                    <div
                      key={api.id}
                      className="border border-outline-variant/20 p-4 rounded-xl flex items-center justify-between opacity-60"
                      aria-disabled="true"
                    >
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full bg-surface-container-high flex items-center justify-center shrink-0">
                          <Icon name={api.icon} className="text-primary" />
                        </div>
                        <div>
                          <h4 className="text-sm font-bold text-on-surface">{api.title}</h4>
                          <p className="text-[10px] font-bold uppercase tracking-wider mt-0.5 text-amber-400">
                            Ainda não disponível
                          </p>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {activeTab === "perfis" && (
              <div className="space-y-6">
                <div>
                  <h3 className="text-lg font-black text-on-surface mb-1">Controle de Acessos e Perfis</h3>
                  <p className="text-sm text-on-surface-variant mb-6">
                    Quem pode ver cada módulo hoje. Esta tela é só leitura: as permissões valem
                    pelo papel do usuário e ainda não podem ser editadas aqui.
                  </p>
                </div>

                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 mb-6">
                  {PROFILES.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setSelectedProfile(p.id)}
                      className={`p-4 text-left transition border-2 rounded-xl bg-[#0F172A] border-outline-variant/20 hover:border-outline-variant/55 ${
                        selectedProfile === p.id ? "border-primary bg-surface-container-highest" : ""
                      }`}
                    >
                      <div className="flex justify-between items-start mb-2">
                        <div className="flex items-center gap-2">
                          <span className={`w-2.5 h-2.5 rounded-full ${p.color}`}></span>
                          <h3 className="font-bold text-on-surface text-xs">{p.label}</h3>
                        </div>
                        <span className="text-[9px] font-black bg-surface-container px-1.5 py-0.5 rounded text-on-surface-variant">
                          {counts ? `${counts[p.id] ?? 0} usu.` : countsError ? "sem dados" : "…"}
                        </span>
                      </div>
                      <p className="text-[10px] text-on-surface-variant leading-relaxed">{p.desc}</p>
                    </button>
                  ))}
                </div>
                {countsError && (
                  <p className="text-xs text-on-surface-variant">
                    Não foi possível carregar a contagem de usuários agora.
                  </p>
                )}

                <div className="border-t border-outline-variant/20 pt-6">
                  <h4 className="text-sm font-bold text-on-surface flex items-center gap-2">
                    <Icon name="admin_panel_settings" className="text-primary" /> O que cada perfil vê
                  </h4>
                  <p className="text-xs text-on-surface-variant mt-1 mb-4">
                    Permissões atuais do perfil{" "}
                    <strong className="text-primary">
                      {PROFILES.find((p) => p.id === selectedProfile)?.label}
                    </strong>{" "}
                    (somente leitura — ainda não dá para alterar por aqui).
                  </p>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead>
                        <tr className="border-b border-outline-variant/20">
                          <th className="py-2 px-3 font-bold text-on-surface-variant uppercase text-[9px] tracking-wider w-1/2">
                            Módulo do Sistema
                          </th>
                          <th className="py-2 px-3 font-bold text-on-surface-variant uppercase text-[9px] tracking-wider text-center">
                            Acesso
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-outline-variant/10">
                        {MODULES.map((mod) => {
                          const allowed = mod.allowed.includes(selectedProfile);
                          return (
                            <tr key={mod.label} className="hover:bg-surface-container-high transition">
                              <td className="py-2.5 px-3 font-medium text-on-surface text-xs">{mod.label}</td>
                              <td className="py-2.5 px-3 text-center">
                                <span
                                  className={`text-[10px] font-bold uppercase ${
                                    allowed ? "text-green-400" : "text-on-surface-variant"
                                  }`}
                                >
                                  {allowed ? "Pode ver" : "Não vê"}
                                </span>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </AppShell>
  );
}
