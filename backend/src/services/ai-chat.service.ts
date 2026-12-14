import { query } from "../database/connection";

interface CopilotMessage {
  role: string;
  text: string;
}

interface VehicleContext {
  brand?: string;
  model?: string;
  plate?: string;
  km?: number;
  avgConsumption?: number | null;
}

export class AiChatService {
  async reply(
    messages: CopilotMessage[],
    activeModule = "dashboard",
    vehicleContext?: VehicleContext
  ): Promise<{ reply: string; module: string }> {
    const lastUser = [...messages].reverse().find((m) => m.role === "user")?.text?.trim() || "";
    const lower = lastUser.toLowerCase();

    const [
      vehicleStats,
      topVehicle,
      topDriver,
      pendingContracts,
      costsRow,
      pendingMaint,
      pendingRuv,
    ] = await Promise.all([
      query<{ total: string; active: string; maintenance: string }>(
        `SELECT CAST(COUNT(*) AS CHAR) as total,
                CAST(SUM(CASE WHEN status='active' THEN 1 ELSE 0 END) AS CHAR) as active,
                CAST(SUM(CASE WHEN status='maintenance' THEN 1 ELSE 0 END) AS CHAR) as maintenance
         FROM vehicles`
      ).catch(() => [{ total: "0", active: "0", maintenance: "0" }]),
      query<{ plate: string; brand: string; model: string; revenue: string }>(
        `SELECT v.plate, v.brand, v.model, CAST(COALESCE(SUM(t.cost),0) AS CHAR) as revenue
         FROM vehicles v LEFT JOIN travels t ON t.vehicle_id = v.id
         GROUP BY v.id ORDER BY revenue DESC LIMIT 1`
      ).catch(() => []),
      query<{ name: string; score: number }>(
        "SELECT name, score FROM drivers WHERE active = 1 ORDER BY score DESC LIMIT 1"
      ).catch(() => []),
      query<{ count: string }>(
        "SELECT CAST(COUNT(*) AS CHAR) as count FROM contracts WHERE status IN ('rascunho', 'enviado')"
      ).catch(() => [{ count: "0" }]),
      query<{ fuel: string; maint: string }>(
        `SELECT CAST(COALESCE((SELECT SUM(cost) FROM fuel_records),0) AS CHAR) as fuel,
                CAST(COALESCE((SELECT SUM(cost) FROM maintenances),0) AS CHAR) as maint`
      ).catch(() => [{ fuel: "0", maint: "0" }]),
      query<{ count: string }>(
        "SELECT CAST(COUNT(*) AS CHAR) as count FROM maintenances WHERE completed_at IS NULL"
      ).catch(() => [{ count: "0" }]),
      query<{ count: string }>(
        "SELECT CAST(COUNT(*) AS CHAR) as count FROM ruv_requests WHERE status = 'pendente'"
      ).catch(() => [{ count: "0" }]),
    ]);

    const vehiclePrefix = vehicleContext?.plate
      ? `Contexto do veículo ${vehicleContext.brand || ""} ${vehicleContext.model || ""} (${vehicleContext.plate}, ${vehicleContext.km ?? 0} km): `
      : "";

    if (lower.includes("óleo") || lower.includes("oleo")) {
      return {
        module: activeModule,
        reply: `${vehiclePrefix}Verifique o nível do óleo com o veículo nivelado e motor desligado há pelo menos 10 minutos. O intervalo preventivo recomendado na FleetAI é a cada 10.000 km; há ${pendingMaint[0]?.count ?? 0} ordem(ns) de manutenção pendente(s) no sistema.`,
      };
    }

    if (lower.includes("freio") || lower.includes("ruído") || lower.includes("ruido")) {
      return {
        module: activeModule,
        reply: `${vehiclePrefix}Ruído ou trepidação nos freios indica desgaste de pastilhas/lonas ou empenamento de disco. Recomendo abrir imediatamente uma Ordem de Manutenção Corretiva em /maintenance e suspender despacho para rotas longas até inspeção.`,
      };
    }

    if (lower.includes("injeção") || lower.includes("injecao") || lower.includes("painel")) {
      return {
        module: activeModule,
        reply: `${vehiclePrefix}Luz de injeção eletrônica acesa pode indicar falha em bicos, sensor MAF/Lambda ou combustível adulterado. Registre a ocorrência com foto em /maintenance e revise o histórico de abastecimentos suspeitos em /fuel.`,
      };
    }

    if (lower.includes("receita") || lower.includes("faturamento")) {
      const top = topVehicle[0];
      if (top) {
        return {
          module: activeModule,
          reply: `O veículo com maior faturamento acumulado em viagens é ${top.brand} ${top.model} (placa ${top.plate}), somando R$ ${Number(top.revenue || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}.`,
        };
      }
    }

    if (lower.includes("contrato")) {
      return {
        module: activeModule,
        reply: `Atualmente existem ${pendingContracts[0]?.count ?? 0} contrato(s) em andamento (rascunho ou enviados aguardando assinatura). Você pode acompanhá-los na aba Comercial ou BI.`,
      };
    }

    if (lower.includes("motorista") || lower.includes("destaque")) {
      const best = topDriver[0];
      if (best) {
        return {
          module: activeModule,
          reply: `O motorista destaque atual é ${best.name}, com score operacional ${Number(best.score).toFixed(0)}/100.`,
        };
      }
    }

    if (lower.includes("custo") || lower.includes("matriz") || lower.includes("gasto")) {
      const fuel = Number(costsRow[0]?.fuel ?? 0);
      const maint = Number(costsRow[0]?.maint ?? 0);
      const total = fuel + maint;
      return {
        module: activeModule,
        reply: `Os custos operacionais registrados somam R$ ${total.toLocaleString("pt-BR", { minimumFractionDigits: 2 })} (Combustível: R$ ${fuel.toLocaleString("pt-BR", { minimumFractionDigits: 2 })} | Manutenção: R$ ${maint.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}).`,
      };
    }

    return {
      module: activeModule,
      reply: `${vehiclePrefix}Panorama atual da frota (módulo ${activeModule}): ${vehicleStats[0]?.total ?? 0} veículo(s) cadastrado(s) (${vehicleStats[0]?.active ?? 0} ativo(s), ${vehicleStats[0]?.maintenance ?? 0} em manutenção), ${pendingMaint[0]?.count ?? 0} manutenção(ões) aberta(s) e ${pendingRuv[0]?.count ?? 0} solicitação(ões) RUV pendente(s). Pergunte sobre óleo, freios, injeção, custos, contratos ou motorista destaque para detalhes.`,
    };
  }
}

export const aiChatService = new AiChatService();
