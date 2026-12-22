"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import AppShell from "@/components/layout/AppShell";
import SatelliteOperationalMap from "@/components/map/SatelliteOperationalMap";
import PeriodLineChart from "@/components/dashboard/PeriodLineChart";
import DateRangePicker, { defaultDateRange, DateRange } from "@/components/forms/DateRangePicker";
import Icon from "@/components/ui/Icon";
import PageHeader from "@/components/ui/PageHeader";
import { copilotApi, dashboardApi, travelsApi } from "@/services/api";
import DemoBadge from "@/components/ui/DemoBadge";
import { extractApiError } from "@/lib/api-errors";
import { DashboardData } from "@/types";
import { formatBRL } from "@/lib/currency";

// ─── Tipos locais ─────────────────────────────────────────────────────────────
// Viagem real vinda de /travels/positions. A posição no mapa é de
// demonstração (sem rastreador GPS), sinalizada com selo na tela.
interface TravelPosition {
  id: string;
  plate: string;
  driver: string;
  origin: string;
  destination: string;
  status: string;
  lat: number;
  lng: number;
  speed?: number;
}

// ─── Chat Messages ─────────────────────────────────────────────────────────────
interface ChatMessage {
  role: "ai" | "user";
  text: string;
}

const INITIAL_CHAT: ChatMessage[] = [
  {
    role: "ai",
    text: "Olá! Sou o assistente do FleetAI. Pergunte sobre manutenção, consumo de combustível ou viagens da frota.",
  },
];

// ─── Helpers ───────────────────────────────────────────────────────────────────
function statusLabel(status: string) {
  if (status === "in_progress") return "EM ANDAMENTO";
  if (status === "scheduled") return "AGENDADA";
  if (status === "completed") return "CONCLUÍDA";
  return status.toUpperCase();
}

function statusChip(status: string) {
  if (status === "in_progress") return "bg-green-500/20 text-green-400 border border-green-500/40";
  if (status === "scheduled") return "bg-amber-500/20 text-amber-400 border border-amber-500/40";
  return "bg-slate-600/30 text-slate-400 border border-slate-500/30";
}

// ─── Main component ────────────────────────────────────────────────────────────
export default function DashboardPage() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [dateRange, setDateRange] = useState<DateRange>(() => defaultDateRange(30));
  const [positions, setPositions] = useState<TravelPosition[]>([]);
  const [selectedTravel, setSelectedTravel] = useState<TravelPosition | null>(null);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>(INITIAL_CHAT);
  const [chatInput, setChatInput] = useState("");
  const [chatLoading, setChatLoading] = useState(false);

  const loadDashboard = useCallback(() => {
    setLoading(true);
    setFetchError(null);
    dashboardApi
      .get({ dateFrom: dateRange.start, dateTo: dateRange.end })
      .then((res) => setData(res.data))
      .catch((err) => {
        setData(null);
        setFetchError(extractApiError(err, "Não foi possível carregar o dashboard."));
      })
      .finally(() => setLoading(false));
  }, [dateRange.start, dateRange.end]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  useEffect(() => {
    travelsApi
      .positions()
      .then((res) => {
        const rows: TravelPosition[] = Array.isArray(res.data) ? res.data : [];
        setPositions(rows);
        setSelectedTravel((prev) => prev ?? rows[0] ?? null);
      })
      .catch(() => setPositions([]));
  }, []);

  async function handleChatSubmit(e: FormEvent) {
    e.preventDefault();
    if (!chatInput.trim() || chatLoading) return;
    const userMsg = chatInput.trim();
    setChatInput("");
    const nextMessages: ChatMessage[] = [...chatMessages, { role: "user", text: userMsg }];
    setChatMessages(nextMessages);
    setChatLoading(true);
    try {
      const res = await copilotApi.chat(
        nextMessages.map((m) => ({ role: m.role === "ai" ? "assistant" : "user", text: m.text })),
        "dashboard"
      );
      const reply = res.data?.reply || res.data?.response || "Sem resposta do assistente.";
      setChatMessages((prev) => [...prev, { role: "ai", text: reply }]);
    } catch (err) {
      setChatMessages((prev) => [
        ...prev,
        { role: "ai", text: extractApiError(err, "Não foi possível falar com o assistente agora. Tente de novo em instantes.") },
      ]);
    } finally {
      setChatLoading(false);
    }
  }

  const kpis = data?.kpis;
  const chartData = useMemo(() => data?.evolution ?? [], [data?.evolution]);
  const fuelCost = kpis?.fuelCost ?? null; // motorista recebe null (sem financeiro)

  return (
    <AppShell>
      <PageHeader
        breadcrumb="Painel Principal"
        eyebrow="PAINEL PRINCIPAL"
        title="PAINEL PRINCIPAL"
        subtitle="Resumo real da frota: viagens, veículos, abastecimento e alertas do sistema."
      />

      {fetchError && (
        <div role="alert" className="mb-4 rounded-xl border border-error/50 bg-error-container/20 p-4 text-sm text-error">
          {fetchError} Os números abaixo podem estar zerados até a conexão voltar.
        </div>
      )}

      {/* ── Top KPI Row ──────────────────────────────────────────────────────── */}
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="raised-card min-w-0 p-3 sm:p-4 bg-[#0c132b]/80 border-outline-variant/30 flex items-center gap-3 sm:gap-4">
          <div className="w-10 h-10 rounded-lg bg-amber-500/15 border border-amber-500/20 flex items-center justify-center shrink-0">
            <Icon name="route" className="text-xl text-[#FCA311]" />
          </div>
          <div>
            <p className="text-[9px] font-bold uppercase text-slate-400 tracking-wider">VIAGENS ATIVAS / REQUISITADAS</p>
            <p className="break-words text-lg font-bold text-white font-mono sm:text-2xl">{kpis?.travels?.total ?? 0} <span className="text-base">Registrada(s)</span></p>
            <p className="text-[9px] text-slate-500 mt-0.5">{kpis?.travels?.completed ?? 0} concluída(s)</p>
          </div>
        </div>

        <div className="raised-card min-w-0 p-3 sm:p-4 bg-[#0c132b]/80 border-outline-variant/30 flex items-center gap-3 sm:gap-4">
          <div className="w-10 h-10 rounded-lg bg-red-500/15 border border-red-500/20 flex items-center justify-center shrink-0">
            <Icon name="warning" className="text-xl text-red-400 animate-pulse" />
          </div>
          <div>
            <p className="text-[9px] font-bold uppercase text-slate-400 tracking-wider">MANUTENÇÕES PENDENTES</p>
            <p className="break-words text-lg font-bold text-red-400 font-mono sm:text-2xl">{kpis?.pendingMaintenance ?? 0} Alerta(s)</p>
            <p className="text-[9px] text-slate-500 mt-0.5">Manutenções pendentes nos próximos 30 dias</p>
          </div>
        </div>

        <div className="raised-card min-w-0 p-3 sm:p-4 bg-[#0c132b]/80 border-outline-variant/30 flex items-center gap-3 sm:gap-4">
          <div className="w-10 h-10 rounded-lg bg-green-500/15 border border-green-500/20 flex items-center justify-center shrink-0">
            <Icon name="trending_up" className="text-xl text-green-400" />
          </div>
          <div>
            <p className="text-[9px] font-bold uppercase text-slate-400 tracking-wider">VIAGENS CONCLUÍDAS</p>
            <p className="text-xl font-bold text-[#FCA311] font-mono">{kpis?.travels?.completed ?? 0}</p>
            <p className="text-[9px] text-slate-500 mt-0.5">de {kpis?.travels?.total ?? 0} viagem(ns) registrada(s)</p>
          </div>
        </div>

        <div className="raised-card min-w-0 p-3 sm:p-4 bg-[#0c132b]/80 border-outline-variant/30 flex items-center gap-3 sm:gap-4">
          <div className="w-10 h-10 rounded-lg bg-blue-500/15 border border-blue-500/20 flex items-center justify-center shrink-0">
            <Icon name="payments" className="text-xl text-blue-400" />
          </div>
          <div>
            <p className="text-[9px] font-bold uppercase text-slate-400 tracking-wider">CUSTOS NO PERÍODO</p>
            <p className="text-xl font-bold text-white font-mono">{fuelCost === null ? "—" : formatBRL(fuelCost)}</p>
            <p className="text-[9px] text-slate-500 mt-0.5">
              {fuelCost === null ? "Custo não exibido para o seu perfil" : `Combustível: ${formatBRL(fuelCost)}`}
            </p>
          </div>
        </div>
      </div>

      {/* ── Secondary KPI Strip ───────────────────────────────────────────────── */}
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="raised-card min-w-0 px-3 sm:px-4 py-3 bg-[#0c132b]/80 border-outline-variant/30 flex items-center gap-3">
          <Icon name="inventory_2" className="text-green-400 text-xl shrink-0" />
          <div>
            <p className="text-[9px] text-slate-400 uppercase font-bold">RUV APROVADAS</p>
            <p className="text-sm font-bold text-white">{kpis?.ruv?.approved ?? 0} Aprovada(s) / {kpis?.ruv?.total ?? 0} Total</p>
          </div>
        </div>
        <div className="raised-card min-w-0 px-3 sm:px-4 py-3 bg-[#0c132b]/80 border-outline-variant/30 flex items-center gap-3">
          <Icon name="directions_car" className="text-primary text-xl shrink-0" />
          <div>
            <p className="text-[9px] text-slate-400 uppercase font-bold">VEÍCULOS NO INVENTÁRIO</p>
            <p className="text-sm font-bold text-white">{kpis?.vehicles?.total ?? 0}/{kpis?.vehicles?.active ?? 0} ativos</p>
          </div>
        </div>
        <div className="raised-card min-w-0 px-3 sm:px-4 py-3 bg-[#0c132b]/80 border-outline-variant/30 flex items-center gap-3">
          <Icon name="person" className="text-secondary text-xl shrink-0" />
          <div>
            <p className="text-[9px] text-slate-400 uppercase font-bold">MOTORISTAS REGISTRADOS</p>
            <p className="text-sm font-bold text-white">{kpis?.drivers ?? 0} Ativo(s)</p>
          </div>
        </div>
        <div className="raised-card min-w-0 px-3 sm:px-4 py-3 bg-[#0c132b]/80 border-outline-variant/30 flex items-center gap-3">
          <Icon name="local_gas_station" className="text-[#FCA311] text-xl shrink-0" />
          <div>
            <p className="text-[9px] text-slate-400 uppercase font-bold">GASTO MÉDIO COMBUSTÍVEL</p>
            <p className="text-sm font-bold text-white">
              {fuelCost === null ? "—" : kpis && kpis.travels.total > 0 ? `${formatBRL(fuelCost / kpis.travels.total)} / Por viagem` : "Sem viagens ainda"}
            </p>
          </div>
        </div>
      </div>

      {/* ── Map + Chart Row ───────────────────────────────────────────────────── */}
      <div className="mb-6 grid gap-6 lg:grid-cols-12">
        {/* Map */}
        <section className="raised-card min-w-0 overflow-hidden lg:col-span-8">
          <div className="border-b border-outline-variant/30 px-4 py-3 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-primary flex items-center gap-2">
                <Icon name="map" className="text-sm" /> MAPA OPERACIONAL
              </h3>
              <p className="text-[9px] text-slate-400 mt-0.5">Viagens reais no mapa de Palmas, TO — posição de demonstração, sem rastreador GPS</p>
            </div>
            <DemoBadge label="Posições de demonstração" />
          </div>
          <SatelliteOperationalMap />
        </section>

        {/* Period Chart */}
        <section className="raised-card min-w-0 p-4 lg:col-span-4 flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-xs font-bold text-primary uppercase tracking-wider">EVOLUÇÃO DO PERÍODO</h3>
              <p className="text-[9px] text-slate-400 mt-0.5">FILTRADO POR: ITINERÁRIO</p>
            </div>
            <div className="flex gap-1">
              <button className="w-6 h-6 rounded bg-blue-600 flex items-center justify-center">
                <span className="text-white text-[9px] font-bold">L</span>
              </button>
            </div>
          </div>
          <PeriodLineChart data={chartData} loading={loading} />
        </section>
      </div>

      {/* ── Viagens reais (posição de demonstração) ─────────────────────── */}
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <h3 className="text-xs font-bold uppercase text-primary">Viagens em andamento e agendadas</h3>
        <DemoBadge label="Posições de demonstração" />
      </div>
      {positions.length === 0 ? (
        <p className="mb-6 raised-card p-5 text-sm text-slate-400">
          Nenhuma viagem em andamento ou agendada no momento.
        </p>
      ) : (
        <>
          <div className="mb-4 flex max-w-full gap-2 overflow-x-auto pb-1">
            {positions.map((t) => (
              <button
                key={t.id}
                onClick={() => setSelectedTravel(t)}
                className={`shrink-0 flex items-center gap-2 rounded-lg border px-3 py-2 text-[10px] font-bold uppercase transition ${
                  selectedTravel?.id === t.id
                    ? "border-green-500/50 bg-green-500/10 text-green-300"
                    : "border-outline-variant/30 bg-[#0c132b]/60 text-slate-400 hover:text-white"
                }`}
              >
                <span>{t.plate} • {t.driver}</span>
                <span className={`text-[8px] px-1.5 py-0.5 rounded uppercase font-bold ${statusChip(t.status)}`}>
                  {statusLabel(t.status)}
                </span>
              </button>
            ))}
          </div>

          {selectedTravel && (
            <div className="mb-6 raised-card p-5 bg-[#0c132b]/80 border-outline-variant/30">
              <div className="flex items-start justify-between flex-wrap gap-4">
                <div>
                  <h4 className="text-sm font-bold text-white uppercase">{selectedTravel.driver}</h4>
                  <p className="text-[10px] text-slate-400 mt-1">Veículo {selectedTravel.plate}</p>
                </div>
                <span className={`text-[10px] font-bold px-3 py-1.5 rounded-full ${statusChip(selectedTravel.status)}`}>
                  {statusLabel(selectedTravel.status)}
                </span>
              </div>
              <div className="mt-4 grid grid-cols-2 gap-6">
                <div>
                  <p className="text-[9px] font-bold text-slate-400 uppercase mb-1">Origem</p>
                  <p className="text-[11px] font-bold text-white">{selectedTravel.origin}</p>
                </div>
                <div>
                  <p className="text-[9px] font-bold text-slate-400 uppercase mb-1">Destino</p>
                  <p className="text-[11px] font-bold text-white">{selectedTravel.destination}</p>
                </div>
              </div>
              <p className="mt-4 flex items-center gap-2 text-[10px] text-amber-300">
                <DemoBadge label="Posição de demonstração" />
                A posição desta viagem no mapa ainda não vem de rastreador GPS.
              </p>
            </div>
          )}
        </>
      )}

      {/* ── Side metrics + Map + Chat ─────────────────────────────────────────── */}
      <div className="mb-6 grid gap-6 lg:grid-cols-12">
        {/* Side metrics */}
        <div className="min-w-0 space-y-3 lg:col-span-8">

          {/* Alertas reais do sistema */}
          <div className="raised-card p-5 bg-[#0c132b]/80 border-outline-variant/30">
            <h3 className="text-xs font-bold uppercase text-primary flex items-center gap-2 mb-4">
              <Icon name="warning" className="text-amber-400" /> ALERTAS DO SISTEMA
            </h3>
            {(data?.alerts ?? []).length === 0 ? (
              <p className="text-[11px] text-slate-400">
                {loading ? "Carregando alertas…" : "Nenhum alerta no momento."}
              </p>
            ) : (
              <ul className="space-y-3">
                {(data?.alerts ?? []).slice(0, 5).map((a, i) => (
                  <li key={`${a.vehicleId}-${i}`} className="rounded-lg border-l-4 border-l-amber-500 bg-[#0F172A]/60 p-4">
                    <p className="text-[9px] font-bold text-amber-400 uppercase mb-1">
                      {a.severity === "high" ? "Prioridade alta" : a.severity === "medium" ? "Prioridade média" : "Prioridade baixa"}
                    </p>
                    <p className="text-[10px] text-slate-300">{a.message}</p>
                    {a.recommendation && (
                      <p className="text-[9px] text-slate-500 mt-1">{a.recommendation}</p>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Veículos reais (sem sensor/telemetria fingida) */}
          <div className="raised-card p-5 bg-[#0c132b]/80 border-outline-variant/30">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <h3 className="text-xs font-bold uppercase text-primary flex items-center gap-2">
                <Icon name="directions_car" /> VEÍCULOS RECENTES
              </h3>
              <DemoBadge label="Telemetria ainda não disponível" />
            </div>
            <p className="text-[9px] text-slate-400 mb-4">
              Lista real da frota. Sensor e telemetria ao vivo ainda não estão conectados.
            </p>
            <div className="max-w-full overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-outline-variant/30 text-[9px] font-bold text-slate-500 uppercase">
                    <th className="py-2 px-2">PLACA</th>
                    <th className="py-2 px-2">VEÍCULO</th>
                    <th className="py-2 px-2">STATUS</th>
                    <th className="py-2 px-2">QUILOMETRAGEM</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant/10">
                  {(data?.vehicles ?? []).length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-4 px-2 text-[10px] text-slate-400">
                        {loading ? "Carregando veículos…" : "Nenhum veículo cadastrado ainda."}
                      </td>
                    </tr>
                  ) : (
                    (data?.vehicles ?? []).map((v) => (
                      <tr key={v.id} className="hover:bg-white/5 transition">
                        <td className="py-3 px-2 text-[10px] font-bold text-[#FCA311] font-mono">{v.plate}</td>
                        <td className="py-3 px-2 text-[10px] text-slate-300">{v.brand} {v.model}</td>
                        <td className="py-3 px-2 text-[10px] text-slate-300">{v.status}</td>
                        <td className="py-3 px-2 text-[10px] font-bold text-white font-mono">
                          {Number(v.mileage ?? 0).toLocaleString("pt-BR")} km
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Chat / AI Panel */}
        <div className="min-w-0 lg:col-span-4 raised-card p-4 bg-[#0c132b]/80 border-outline-variant/30 flex flex-col h-full min-h-[420px]">
          <div className="flex items-center justify-between mb-3 border-b border-outline-variant/20 pb-3">
            <div>
              <h3 className="text-xs font-bold text-primary uppercase flex items-center gap-2">
                <Icon name="psychology" className="text-sm" /> ASSISTÊNCIA INTELIGENTE
              </h3>
              <p className="text-[9px] text-slate-400 mt-0.5">Assistente conectado ao sistema</p>
            </div>
            <div className="flex gap-1.5">
              <button className="w-6 h-6 rounded bg-blue-600 flex items-center justify-center text-white text-[9px] font-bold">L</button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto space-y-3 mb-4 pr-1 custom-scrollbar">
            {chatMessages.map((msg, i) => (
              <div key={i} className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}>
                {msg.role === "ai" && (
                  <div className="w-6 h-6 rounded-full bg-blue-600 flex items-center justify-center text-white text-[8px] font-bold mr-2 shrink-0 mt-1">AI</div>
                )}
                <div
                  className={`max-w-[85%] rounded-xl p-3 text-[10px] leading-relaxed ${
                    msg.role === "ai"
                      ? "bg-[#0F172A]/80 border border-outline-variant/20 text-slate-300"
                      : "bg-blue-600 text-white ml-auto"
                  }`}
                >
                  {msg.text}
                </div>
              </div>
            ))}
            {chatLoading && (
              <div className="flex justify-start">
                <div className="w-6 h-6 rounded-full bg-blue-600 flex items-center justify-center text-white text-[8px] font-bold mr-2 shrink-0">AI</div>
                <div className="bg-[#0F172A]/80 border border-outline-variant/20 rounded-xl p-3 text-[10px] text-slate-400 flex items-center gap-2">
                  <span className="w-1.5 h-1.5 bg-blue-400 rounded-full animate-bounce" />
                  <span className="w-1.5 h-1.5 bg-blue-400 rounded-full animate-bounce [animation-delay:0.1s]" />
                  <span className="w-1.5 h-1.5 bg-blue-400 rounded-full animate-bounce [animation-delay:0.2s]" />
                </div>
              </div>
            )}
          </div>

          <form onSubmit={handleChatSubmit} className="flex gap-2">
            <input
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              placeholder="Pergunte sobre a frota..."
              className="flex-1 text-[10px] h-9 bg-[#0b0e14]/80 border border-outline-variant/30 rounded-lg px-3 text-slate-300 focus:outline-none focus:border-primary/50 placeholder-slate-600"
            />
            <button type="submit" disabled={!chatInput.trim() || chatLoading} className="w-9 h-9 rounded-lg bg-blue-600 hover:bg-blue-500 flex items-center justify-center transition disabled:opacity-40">
              <Icon name="send" className="text-white text-sm" />
            </button>
          </form>

          {/* Módulo Preditivo */}
          <div className="mt-3 pt-3 border-t border-outline-variant/20">
            <div className="flex items-center justify-between text-[9px]">
              <span className="text-slate-400">As respostas vêm do assistente do sistema.</span>
            </div>
          </div>
        </div>
      </div>

      {/* ── Resumo real ─────────────────────────────────────────────────── */}
      <div className="mb-6 raised-card p-5 bg-[#0c132b]/80 border-outline-variant/30">
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-3">
          <div className="flex items-center gap-3">
            <span className="w-2 h-2 rounded-full bg-green-400 shrink-0" />
            <div>
              <p className="text-[9px] text-slate-400 uppercase font-bold">Viagens concluídas</p>
              <p className="text-sm font-bold text-green-400">{kpis?.travels?.completed ?? 0} concluída(s)</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <span className="w-2 h-2 rounded-full bg-[#FCA311] shrink-0" />
            <div>
              <p className="text-[9px] text-slate-400 uppercase font-bold">Gasto com combustível</p>
              <p className="text-sm font-bold text-[#FCA311]">{fuelCost === null ? "—" : formatBRL(fuelCost)}</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <span className="w-2 h-2 rounded-full bg-blue-400 shrink-0" />
            <div>
              <p className="text-[9px] text-slate-400 uppercase font-bold">Veículos ativos</p>
              <p className="text-sm font-bold text-blue-400">
                {kpis?.vehicles?.active ?? 0} de {kpis?.vehicles?.total ?? 0}
              </p>
            </div>
          </div>
        </div>
      </div>

    </AppShell>
  );
}
