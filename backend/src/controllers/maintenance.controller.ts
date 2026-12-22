import { Request, Response } from "express";
import { maintenanceService } from "../services/maintenance.service";
import { sendError } from "../utils/errors";

export class MaintenanceController {
  async list(_req: Request, res: Response) {
    try {
      return res.json(await maintenanceService.findAll());
    } catch (err) {
      console.error("[maintenance.list]", err);
      return sendError(res, 500, "Erro ao listar manutenções");
    }
  }

  async create(req: Request, res: Response) {
    try {
      const { vehicle_id, type, description, cost, scheduled_at } = req.body ?? {};
      if (!vehicle_id || !type || !description || !scheduled_at) {
        return sendError(res, 400, "vehicle_id, type, description e scheduled_at são obrigatórios");
      }
      const maintenance = await maintenanceService.create({
        vehicle_id,
        type,
        description,
        cost,
        scheduled_at,
      });
      return res.status(201).json(maintenance);
    } catch (e) {
      return sendError(res, 400, e instanceof Error ? e.message : "Erro ao criar manutenção");
    }
  }

  async complete(req: Request, res: Response) {
    try {
      const maintenance = await maintenanceService.complete(req.params.id);
      if (!maintenance) return sendError(res, 404, "Manutenção não encontrada");
      return res.json(maintenance);
    } catch (err) {
      console.error("[maintenance.complete]", err);
      return sendError(res, 500, "Erro ao finalizar manutenção");
    }
  }

  async get(req: Request, res: Response) {
    try {
      const maintenance = await maintenanceService.findById(req.params.id);
      if (!maintenance) return sendError(res, 404, "Manutenção não encontrada");
      return res.json(maintenance);
    } catch (err) {
      console.error("[maintenance.get]", err);
      return sendError(res, 500, "Erro ao obter manutenção");
    }
  }

  async update(req: Request, res: Response) {
    try {
      const { vehicle_id, type, description, cost, scheduled_at } = req.body ?? {};
      const maintenance = await maintenanceService.update(req.params.id, {
        vehicle_id: vehicle_id ? String(vehicle_id) : undefined,
        type,
        description: description ? String(description) : undefined,
        cost: cost !== undefined ? Number(cost) : undefined,
        scheduled_at: scheduled_at ? String(scheduled_at) : undefined,
      });
      if (!maintenance) return sendError(res, 404, "Manutenção não encontrada");
      return res.json(maintenance);
    } catch (e) {
      return sendError(res, 400, e instanceof Error ? e.message : "Erro ao atualizar manutenção");
    }
  }

  async delete(req: Request, res: Response) {
    try {
      const deleted = await maintenanceService.delete(req.params.id);
      if (!deleted) return sendError(res, 404, "Manutenção não encontrada");
      return res.status(204).send();
    } catch (err) {
      console.error("[maintenance.delete]", err);
      return sendError(res, 500, "Erro ao excluir manutenção");
    }
  }

  async alerts(_req: Request, res: Response) {
    try {
      const result = await maintenanceService.getAlerts();
      return res.json(result);
    } catch (err) {
      console.error("[maintenance.alerts]", err);
      return sendError(res, 500, "Erro ao obter alertas de manutenção");
    }
  }
}

export const maintenanceController = new MaintenanceController();
