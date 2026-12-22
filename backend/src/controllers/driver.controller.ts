import { Request, Response } from "express";
import { driverService, sanitizeDriver } from "../services/driver.service";
import { sendError } from "../utils/errors";
import { isManagerRole, normalizeRole } from "../utils/validators";

export class DriverController {
  async list(req: Request, res: Response) {
    try {
      const role = normalizeRole(req.user?.role ?? "");
      if (isManagerRole(role)) {
        return res.json(await driverService.findAll());
      }
      if (role === "motorista") {
        const ownId = await driverService.findOwnDriverId(req.user!.userId);
        if (!ownId) return res.json([]);
        const own = await driverService.findById(ownId);
        return res.json(own ? [sanitizeDriver(own as unknown as Record<string, unknown>)] : []);
      }
      return sendError(res, 403, "Permissão insuficiente");
    } catch (err) {
      console.error("[driver.list]", err);
      return sendError(res, 500, "Erro ao listar motoristas");
    }
  }

  async get(req: Request, res: Response) {
    try {
      const role = normalizeRole(req.user?.role ?? "");
      const driver = await driverService.findById(req.params.id);
      if (!driver) return sendError(res, 404, "Motorista não encontrado");
      if (isManagerRole(role)) {
        const images = await driverService.findImages(req.params.id);
        return res.json({ driver, images });
      }
      if (role === "motorista") {
        const ownId = await driverService.findOwnDriverId(req.user!.userId);
        if (!ownId || ownId !== req.params.id) {
          return sendError(res, 403, "Permissão insuficiente");
        }
        return res.json({
          driver: sanitizeDriver(driver as unknown as Record<string, unknown>),
          images: [],
        });
      }
      return sendError(res, 403, "Permissão insuficiente");
    } catch (err) {
      console.error("[driver.get]", err);
      return sendError(res, 500, "Erro ao obter motorista");
    }
  }

  async create(req: Request, res: Response) {
    const { name, license_number, phone, cpf, rg, cnh_category, cnh_expiry, status, vehicle_id, user_id } =
      req.body ?? {};
    if (!name || !license_number) {
      return sendError(res, 400, "Nome e CNH são obrigatórios");
    }
    try {
      const driver = await driverService.create({
        name: String(name),
        license_number: String(license_number),
        phone: phone ? String(phone) : undefined,
        cpf: cpf ? String(cpf) : undefined,
        rg: rg ? String(rg) : undefined,
        cnh_category: cnh_category ? String(cnh_category) : undefined,
        cnh_expiry: cnh_expiry ? String(cnh_expiry) : undefined,
        status: status ? String(status) : undefined,
        vehicle_id: vehicle_id ? String(vehicle_id) : undefined,
        user_id: user_id ? String(user_id) : undefined,
      });
      return res.status(201).json(driver);
    } catch (e) {
      return sendError(res, 400, e instanceof Error ? e.message : "Erro ao cadastrar motorista");
    }
  }

  async update(req: Request, res: Response) {
    try {
      const driver = await driverService.update(req.params.id, req.body);
      if (!driver) return sendError(res, 404, "Motorista não encontrado");
      return res.json(driver);
    } catch (e) {
      return sendError(res, 400, e instanceof Error ? e.message : "Erro ao atualizar");
    }
  }

  async delete(req: Request, res: Response) {
    try {
      const deleted = await driverService.delete(req.params.id);
      if (!deleted) return sendError(res, 404, "Motorista não encontrado");
      return res.status(204).send();
    } catch (e) {
      return sendError(res, 400, e instanceof Error ? e.message : "Erro ao excluir");
    }
  }

  async score(req: Request, res: Response) {
    try {
      const role = normalizeRole(req.user?.role ?? "");
      if (!isManagerRole(role)) {
        if (role !== "motorista") return sendError(res, 403, "Permissão insuficiente");
        const ownId = await driverService.findOwnDriverId(req.user!.userId);
        if (!ownId || ownId !== req.params.id) {
          return sendError(res, 403, "Permissão insuficiente");
        }
      }
      const score = await driverService.refreshScore(req.params.id);
      return res.json({ driverId: req.params.id, score });
    } catch (err) {
      console.error("[driver.score]", err);
      return sendError(res, 500, "Erro ao calcular score do motorista");
    }
  }
}

export const driverController = new DriverController();
