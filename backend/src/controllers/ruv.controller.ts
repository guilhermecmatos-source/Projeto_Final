import { Request, Response } from "express";
import { ruvService, RuvRequest } from "../services/ruv.service";
import { auditService } from "../services/audit.service";
import { normalizeRole } from "../utils/validators";
import { sendError } from "../utils/errors";

const RUV_MANAGER_ROLES = new Set(["gestor", "administrador"]);

function mapRuvToFrontend(ruv: RuvRequest | null) {
  if (!ruv) return ruv;
  let status: string = ruv.status;
  if (status === "pendente") status = "pending";
  else if (status === "aprovado") status = "approved";
  else if (status === "rejeitado") status = "rejected";

  return {
    ...ruv,
    service: ruv.purpose,
    status,
    route_change: Boolean(ruv.route_change),
  };
}

export class RuvController {
  async list(req: Request, res: Response) {
    try {
      const status = req.query.status as string | undefined;
      let dbStatus: string | undefined;
      if (status === "pending") dbStatus = "pendente";
      else if (status === "approved") dbStatus = "aprovado";
      else if (status === "rejected") dbStatus = "rejeitado";
      else dbStatus = status;

      const role = normalizeRole(req.user!.role);
      const items = RUV_MANAGER_ROLES.has(role)
        ? await ruvService.findAll(dbStatus)
        : await ruvService.findAllForRequester(req.user!.userId, dbStatus);
      return res.json(items.map(mapRuvToFrontend));
    } catch (err) {
      console.error("[ruvController.list]", err);
      return sendError(res, 500, "Erro ao carregar solicitações RUV");
    }
  }

  async get(req: Request, res: Response) {
    try {
      const item = await ruvService.findById(req.params.id);
      if (!item) return sendError(res, 404, "Solicitação não encontrada");
      const role = normalizeRole(req.user!.role);
      if (!RUV_MANAGER_ROLES.has(role) && item.requester_id !== req.user!.userId) {
        return sendError(res, 403, "Permissão insuficiente");
      }
      return res.json(mapRuvToFrontend(item));
    } catch (err) {
      console.error("[ruvController.get]", err);
      return sendError(res, 500, "Erro ao carregar solicitação RUV");
    }
  }

  async create(req: Request, res: Response) {
    try {
      const body = req.body ?? {};
      const item = await ruvService.create({
        requester_id: req.user!.userId,
        requester_name: body.requester_name,
        auth_number: body.auth_number,
        origin: body.origin,
        destination: body.destination,
        purpose: body.purpose || body.service,
        passengers: body.passengers,
        descricao: body.descricao,
        quantidade: body.quantidade ? Number(body.quantidade) : undefined,
        time_from: body.time_from,
        time_to: body.time_to,
        vehicle_type: body.vehicle_type,
        authorization_ref: body.authorization_ref,
        fuel_type: body.fuel_type,
        route_change: body.route_change,
        alt_destination: body.alt_destination,
        alt_objective: body.alt_objective,
        vehicle_id: body.vehicle_id,
        driver_id: body.driver_id,
      });
      await auditService.log({
        entityType: "ruv_request",
        entityId: item.id,
        action: "create",
        userId: req.user?.userId,
        userEmail: req.user?.email,
      });
      return res.status(201).json(mapRuvToFrontend(item));
    } catch (e) {
      return sendError(res, 400, e instanceof Error ? e.message : "Erro ao criar solicitação");
    }
  }

  async approve(req: Request, res: Response) {
    try {
      const item = await ruvService.approve(
        req.params.id,
        req.user!.userId,
        req.body?.justification
      );
      if (!item) return sendError(res, 404, "Solicitação não encontrada");
      await auditService.log({
        entityType: "ruv_request",
        entityId: item.id,
        action: "update",
        userId: req.user?.userId,
        userEmail: req.user?.email,
        details: "aprovado",
      });
      return res.json(mapRuvToFrontend(item));
    } catch (err) {
      console.error("[ruvController.approve]", err);
      return sendError(res, 500, "Erro ao aprovar solicitação RUV");
    }
  }

  async reject(req: Request, res: Response) {
    try {
      const item = await ruvService.reject(
        req.params.id,
        req.user!.userId,
        req.body?.justification
      );
      if (!item) return sendError(res, 404, "Solicitação não encontrada");
      await auditService.log({
        entityType: "ruv_request",
        entityId: item.id,
        action: "update",
        userId: req.user?.userId,
        userEmail: req.user?.email,
        details: "rejeitado",
      });
      return res.json(mapRuvToFrontend(item));
    } catch (e) {
      return sendError(res, 400, e instanceof Error ? e.message : "Erro ao rejeitar solicitação");
    }
  }
}

export const ruvController = new RuvController();
