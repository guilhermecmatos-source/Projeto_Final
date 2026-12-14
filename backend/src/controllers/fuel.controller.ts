import { Request, Response } from "express";
import { fuelService } from "../services/fuel.service";
import { sendError } from "../utils/errors";

export class FuelController {
  async list(_req: Request, res: Response) {
    try {
      return res.json(await fuelService.findAll());
    } catch (err) {
      console.error("[fuel.list]", err);
      return sendError(res, 500, "Erro ao listar abastecimentos");
    }
  }

  async create(req: Request, res: Response) {
    try {
      const { vehicle_id, driver_id, liters, cost, mileage_at_fill, station, filled_at, receipt_url } =
        req.body ?? {};
      if (!vehicle_id || liters === undefined || cost === undefined || mileage_at_fill === undefined) {
        return sendError(res, 400, "vehicle_id, liters, cost e mileage_at_fill são obrigatórios");
      }
      const record = await fuelService.create({
        vehicle_id,
        driver_id,
        liters: Number(liters),
        cost: Number(cost),
        mileage_at_fill: Number(mileage_at_fill),
        station,
        filled_at,
        receipt_url,
      });
      return res.status(201).json(record);
    } catch (e) {
      return sendError(res, 400, e instanceof Error ? e.message : "Erro ao registrar abastecimento");
    }
  }

  async report(req: Request, res: Response) {
    try {
      const report = await fuelService.getReport(req.query.vehicleId as string | undefined);
      return res.json(report);
    } catch (err) {
      console.error("[fuel.report]", err);
      return sendError(res, 500, "Erro ao gerar relatório de combustível");
    }
  }

  async monthly(req: Request, res: Response) {
    try {
      const data = await fuelService.getMonthly(req.query.plate as string | undefined);
      return res.json(data);
    } catch (err) {
      console.error("[fuel.monthly]", err);
      return sendError(res, 500, "Erro ao gerar gráfico mensal de combustível");
    }
  }

  async patterns(req: Request, res: Response) {
    try {
      const alerts = await fuelService.detectPatterns(req.params.vehicleId);
      return res.json(alerts);
    } catch (err) {
      console.error("[fuel.patterns]", err);
      return sendError(res, 500, "Erro ao analisar padrões de combustível");
    }
  }
}

export const fuelController = new FuelController();
