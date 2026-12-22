import { Request, Response } from "express";
import { fuelService } from "../services/fuel.service";
import { driverService } from "../services/driver.service";
import { sendError } from "../utils/errors";
import { isManagerRole, normalizeRole } from "../utils/validators";

export class FuelController {
  async list(req: Request, res: Response) {
    try {
      const all = await fuelService.findAll();
      if (isManagerRole(req.user?.role)) return res.json(all);
      const ownId = await driverService.findOwnDriverId(req.user!.userId);
      if (!ownId) return res.json([]);
      return res.json(all.filter((f) => String(f.driver_id) === ownId));
    } catch (err) {
      console.error("[fuel.list]", err);
      return sendError(res, 500, "Erro ao listar abastecimentos");
    }
  }

  async get(req: Request, res: Response) {
    try {
      const record = await fuelService.findById(req.params.id);
      if (!record) return sendError(res, 404, "Abastecimento não encontrado");
      if (!isManagerRole(req.user?.role)) {
        const ownId = await driverService.findOwnDriverId(req.user!.userId);
        if (!ownId || String(record.driver_id) !== ownId) {
          return sendError(res, 403, "Permissão insuficiente");
        }
      }
      return res.json(record);
    } catch (err) {
      console.error("[fuel.get]", err);
      return sendError(res, 500, "Erro ao obter abastecimento");
    }
  }

  async create(req: Request, res: Response) {
    try {
      const { vehicle_id, driver_id, liters, cost, mileage_at_fill, station, filled_at, receipt_url } =
        req.body ?? {};
      if (!vehicle_id || liters === undefined || cost === undefined || mileage_at_fill === undefined) {
        return sendError(res, 400, "vehicle_id, liters, cost e mileage_at_fill são obrigatórios");
      }
      let effectiveDriverId = driver_id ? String(driver_id) : undefined;
      if (normalizeRole(req.user?.role ?? "") === "motorista") {
        const ownId = await driverService.findOwnDriverId(req.user!.userId);
        if (!ownId) {
          return sendError(res, 403, "Seu login não está vinculado a um cadastro de motorista.");
        }
        if (effectiveDriverId && effectiveDriverId !== ownId) {
          return sendError(res, 403, "Motorista só pode registrar abastecimento para si mesmo.");
        }
        effectiveDriverId = ownId;
      }
      const record = await fuelService.create({
        vehicle_id: String(vehicle_id),
        driver_id: effectiveDriverId,
        liters: Number(liters),
        cost: Number(cost),
        mileage_at_fill: Number(mileage_at_fill),
        station: station ? String(station) : undefined,
        filled_at: filled_at ? String(filled_at) : undefined,
        receipt_url: receipt_url ? String(receipt_url) : undefined,
      });
      return res.status(201).json(record);
    } catch (e) {
      return sendError(res, 400, e instanceof Error ? e.message : "Erro ao registrar abastecimento");
    }
  }

  async update(req: Request, res: Response) {
    try {
      const body = req.body ?? {};
      const record = await fuelService.update(req.params.id, {
        vehicle_id: body.vehicle_id ? String(body.vehicle_id) : undefined,
        driver_id:
          body.driver_id === undefined
            ? undefined
            : body.driver_id
              ? String(body.driver_id)
              : null,
        liters: body.liters !== undefined ? Number(body.liters) : undefined,
        cost: body.cost !== undefined ? Number(body.cost) : undefined,
        mileage_at_fill:
          body.mileage_at_fill !== undefined ? Number(body.mileage_at_fill) : undefined,
        station: body.station ? String(body.station) : undefined,
        filled_at: body.filled_at ? String(body.filled_at) : undefined,
        receipt_url: body.receipt_url ? String(body.receipt_url) : undefined,
      });
      if (!record) return sendError(res, 404, "Abastecimento não encontrado");
      return res.json(record);
    } catch (e) {
      return sendError(res, 400, e instanceof Error ? e.message : "Erro ao atualizar abastecimento");
    }
  }

  async delete(req: Request, res: Response) {
    try {
      const deleted = await fuelService.delete(req.params.id);
      if (!deleted) return sendError(res, 404, "Abastecimento não encontrado");
      return res.status(204).send();
    } catch (err) {
      console.error("[fuel.delete]", err);
      return sendError(res, 500, "Erro ao excluir abastecimento");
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
