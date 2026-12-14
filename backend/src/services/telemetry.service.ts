import crypto from "crypto";
import { query } from "../database/connection";
import { predictiveService } from "../ai/predictive.service";
import { TelemetryAlertItem } from "../models/types";
import { emitTelemetryAlert } from "../realtime/socket";

function mapPredictiveCategory(type: string): TelemetryAlertItem["type"] {
  if (type === "driver_performance") return "fatigue";
  if (type === "route_deviation") return "route_deviation";
  return "mechanical";
}

function mapSeverity(sev: string): TelemetryAlertItem["severity"] {
  if (sev === "critical" || sev === "high" || sev === "medium") return sev;
  return "medium";
}

export class TelemetryService {
  async getAlerts() {
    const [stored, predictive] = await Promise.all([
      query<{
        id: string;
        type: string;
        severity: string;
        title: string;
        message: string;
        metadata: string | Record<string, unknown> | null;
        created_at: Date;
      }>("SELECT * FROM telemetry_alerts WHERE resolved = 0 ORDER BY created_at DESC LIMIT 20").catch(() => []),
      predictiveService.generateAllAlerts().catch(() => []),
    ]);

    const mappedStored: TelemetryAlertItem[] = stored.map((row) => ({
      id: row.id,
      type: mapPredictiveCategory(row.type),
      severity: mapSeverity(row.severity),
      title: row.title,
      message: row.message,
      timestamp: new Date(row.created_at).toISOString(),
      metadata:
        typeof row.metadata === "string"
          ? (() => {
              try {
                return JSON.parse(row.metadata);
              } catch {
                return {};
              }
            })()
          : row.metadata || {},
    }));

    const mappedPredictive: TelemetryAlertItem[] = predictive.map((p, idx) => ({
      id: `pred-${p.type}-${p.vehicleId || idx}`,
      type: mapPredictiveCategory(p.type),
      severity: p.severity === "high" ? "high" : "medium",
      title: p.type === "suspicious_fuel" ? "Alerta de Combustível" : p.type === "driver_performance" ? "Alerta de Condutor" : "Manutenção Preditiva",
      message: p.message,
      timestamp: new Date().toISOString(),
      metadata: { vehicleId: p.vehicleId, recommendation: p.recommendation },
    }));

    const alerts = [...mappedStored, ...mappedPredictive];
    return {
      alerts,
      generatedAt: new Date().toISOString(),
      total: alerts.length,
    };
  }

  async getHistory() {
    const rows = await query<{
      id: string;
      type: string;
      severity: string;
      title: string;
      message: string;
      metadata: string | Record<string, unknown> | null;
      created_at: Date;
    }>("SELECT * FROM telemetry_alerts ORDER BY created_at DESC LIMIT 50");

    return rows.map((row) => ({
      id: row.id,
      type: mapPredictiveCategory(row.type),
      severity: mapSeverity(row.severity),
      title: row.title,
      message: row.message,
      timestamp: new Date(row.created_at).toISOString(),
      metadata:
        typeof row.metadata === "string"
          ? (() => {
              try {
                return JSON.parse(row.metadata);
              } catch {
                return {};
              }
            })()
          : row.metadata || {},
    }));
  }

  async simulate(data: {
    category: string;
    title: string;
    message: string;
    severity: string;
  }): Promise<TelemetryAlertItem> {
    const id = crypto.randomUUID();
    const type = mapPredictiveCategory(data.category);
    const severity = mapSeverity(data.severity);
    const title = data.title.trim();
    const message = data.message.trim();
    const metadata = { simulated: true, category: data.category };

    await query(
      `INSERT INTO telemetry_alerts (id, type, severity, title, message, metadata)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [id, type, severity, title, message, JSON.stringify(metadata)]
    );

    const alert: TelemetryAlertItem = {
      id,
      type,
      severity,
      title,
      message,
      timestamp: new Date().toISOString(),
      metadata,
    };

    emitTelemetryAlert(alert);
    return alert;
  }
}

export const telemetryService = new TelemetryService();
