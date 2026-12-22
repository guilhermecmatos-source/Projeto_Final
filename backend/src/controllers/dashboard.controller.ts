import { Request, Response } from "express";
import { dashboardService } from "../services/dashboard.service";
import { sendError } from "../utils/errors";
import { isManagerRole } from "../utils/validators";

export class DashboardController {
  async index(req: Request, res: Response) {
    try {
      const dateFrom = req.query.dateFrom as string | undefined;
      const dateTo = req.query.dateTo as string | undefined;
      const [kpis, alerts, vehicles, forecast, evolution] = await Promise.all([
        dashboardService.getKpis(),
        dashboardService.getAlerts(),
        dashboardService.getRecentVehicles(),
        dashboardService.getDemandForecast(),
        dashboardService.getPeriodEvolution(dateFrom, dateTo),
      ]);
      if (!isManagerRole(req.user?.role)) {
        // Sem financeiro para motorista/solicitante.
        const safeKpis = { ...kpis, fuelCost: null };
        const safeEvolution = evolution.map((e) => ({ ...e, combustivel: null }));
        return res.json({ kpis: safeKpis, alerts, vehicles, forecast, evolution: safeEvolution });
      }
      return res.json({ kpis, alerts, vehicles, forecast, evolution });
    } catch (err) {
      console.error("[dashboard]", err);
      return sendError(res, 500, "Erro ao carregar dashboard");
    }
  }

  async analytics(_req: Request, res: Response) {
    try {
      return res.json(await dashboardService.getAnalytics());
    } catch (err) {
      console.error("[dashboard.analytics]", err);
      return sendError(res, 500, "Erro ao carregar analytics executivo");
    }
  }
}

export const dashboardController = new DashboardController();
