import { Request, Response } from "express";
import { telemetryService } from "../services/telemetry.service";
import { sendError } from "../utils/errors";

export class TelemetryController {
  async alerts(_req: Request, res: Response) {
    try {
      return res.json(await telemetryService.getAlerts());
    } catch (err) {
      console.error("[telemetry.alerts]", err);
      return sendError(res, 500, "Erro ao obter alertas de telemetria");
    }
  }

  async history(_req: Request, res: Response) {
    try {
      return res.json(await telemetryService.getHistory());
    } catch (err) {
      console.error("[telemetry.history]", err);
      return sendError(res, 500, "Erro ao obter histórico de telemetria");
    }
  }

  async simulate(req: Request, res: Response) {
    try {
      const { category, title, message, severity } = req.body ?? {};
      if (!title || !message) {
        return sendError(res, 400, "title e message são obrigatórios");
      }
      const alert = await telemetryService.simulate({
        category: String(category || "mechanical"),
        title: String(title),
        message: String(message),
        severity: String(severity || "high"),
      });
      return res.status(201).json(alert);
    } catch (err) {
      console.error("[telemetry.simulate]", err);
      return sendError(res, 500, "Erro ao simular alerta de telemetria");
    }
  }
}

export const telemetryController = new TelemetryController();
