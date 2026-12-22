import { Request, Response } from "express";
import { travelService } from "../services/travel.service";
import { driverService } from "../services/driver.service";
import { auditService } from "../services/audit.service";
import { sendError } from "../utils/errors";
import { isManagerRole, normalizeRole } from "../utils/validators";

function stripCost<T extends Record<string, unknown>>(travel: T): T {
  const copy: Record<string, unknown> = { ...travel };
  delete copy.cost;
  return copy as T;
}

export class TravelController {
  private async ownDriverId(req: Request): Promise<string | null> {
    return driverService.findOwnDriverId(req.user!.userId);
  }

  async list(req: Request, res: Response) {
    try {
      const role = normalizeRole(req.user?.role ?? "");
      const search = req.query.search as string | undefined;
      const all = await travelService.findAll(search);
      if (isManagerRole(role)) return res.json(all);
      if (role === "motorista") {
        const ownId = await this.ownDriverId(req);
        if (!ownId) return res.json([]);
        return res.json(
          all
            .filter((t) => String(t.driver_id) === ownId)
            .map((t) => stripCost(t as unknown as Record<string, unknown>))
        );
      }
      return sendError(res, 403, "Permissão insuficiente");
    } catch (err) {
      console.error("[travel.list]", err);
      return sendError(res, 500, "Erro ao listar viagens");
    }
  }

  async carpool(req: Request, res: Response) {
    try {
      if (!isManagerRole(req.user?.role)) {
        return sendError(res, 403, "Permissão insuficiente");
      }
      return res.json(await travelService.findCarpoolMatches());
    } catch (err) {
      console.error("[travel.carpool]", err);
      return sendError(res, 500, "Erro ao buscar caronas");
    }
  }

  async positions(req: Request, res: Response) {
    try {
      const role = normalizeRole(req.user?.role ?? "");
      const positions = await travelService.findPositions();
      if (isManagerRole(role)) return res.json(positions);
      if (role === "motorista") {
        const ownId = await this.ownDriverId(req);
        if (!ownId) return res.json([]);
        const ownTravels = (await travelService.findAll()).filter(
          (t) => String(t.driver_id) === ownId
        );
        const ownIds = new Set(ownTravels.map((t) => String(t.id)));
        return res.json(positions.filter((p) => ownIds.has(String(p.id))));
      }
      return sendError(res, 403, "Permissão insuficiente");
    } catch (err) {
      console.error("[travel.positions]", err);
      return sendError(res, 500, "Erro ao obter posições");
    }
  }

  async get(req: Request, res: Response) {
    try {
      const travel = await travelService.findById(req.params.id);
      if (!travel) return sendError(res, 404, "Viagem não encontrada");
      const role = normalizeRole(req.user?.role ?? "");
      if (isManagerRole(role)) return res.json(travel);
      if (role === "motorista") {
        const ownId = await this.ownDriverId(req);
        if (!ownId || String(travel.driver_id) !== ownId) {
          return sendError(res, 403, "Permissão insuficiente");
        }
        return res.json(stripCost(travel as unknown as Record<string, unknown>));
      }
      return sendError(res, 403, "Permissão insuficiente");
    } catch (err) {
      console.error("[travel.get]", err);
      return sendError(res, 500, "Erro ao obter viagem");
    }
  }

  async create(req: Request, res: Response) {
    const {
      vehicle_id,
      driver_id,
      origin,
      destination,
      distance_km,
      fuel_consumption,
      km_start,
      km_end,
      estimated_duration_min,
      cost,
      checklist_departure,
      checklist_arrival,
    } = req.body ?? {};
    if (!vehicle_id || !origin || !destination) {
      return sendError(res, 400, "Veículo, origem e destino são obrigatórios");
    }
    try {
      const role = normalizeRole(req.user?.role ?? "");
      let effectiveDriverId = driver_id ? String(driver_id) : undefined;
      if (role === "motorista") {
        const ownId = await this.ownDriverId(req);
        if (!ownId) {
          return sendError(res, 403, "Seu login não está vinculado a um cadastro de motorista.");
        }
        if (effectiveDriverId && effectiveDriverId !== ownId) {
          return sendError(res, 403, "Motorista só pode criar viagem para si mesmo.");
        }
        effectiveDriverId = ownId;
      } else if (isManagerRole(role)) {
        if (!effectiveDriverId) {
          return sendError(res, 400, "Motorista é obrigatório: informe driver_id de um motorista ativo.");
        }
      } else {
        return sendError(res, 403, "Permissão insuficiente");
      }
      const travel = await travelService.create({
        vehicle_id: String(vehicle_id),
        driver_id: effectiveDriverId,
        origin: String(origin),
        destination: String(destination),
        distance_km,
        fuel_consumption,
        km_start,
        km_end,
        estimated_duration_min,
        cost: role === "motorista" ? undefined : cost,
        checklist_departure,
        checklist_arrival,
      });
      if (travel) {
        await auditService.log({
          entityType: "travel",
          entityId: travel.id,
          action: "create",
          userId: req.user?.userId,
          userEmail: req.user?.email,
        });
      }
      return res
        .status(201)
        .json(
          role === "motorista" && travel
            ? stripCost(travel as unknown as Record<string, unknown>)
            : travel
        );
    } catch (e) {
      return sendError(res, 400, e instanceof Error ? e.message : "Erro ao criar viagem");
    }
  }

  async update(req: Request, res: Response) {
    try {
      const current = await travelService.findById(req.params.id);
      if (!current) return sendError(res, 404, "Viagem não encontrada");
      const role = normalizeRole(req.user?.role ?? "");
      const body = { ...(req.body ?? {}) };
      if (role === "motorista") {
        const ownId = await this.ownDriverId(req);
        if (!ownId || String(current.driver_id) !== ownId) {
          return sendError(res, 403, "Motorista só pode alterar a própria viagem.");
        }
        if (body.driver_id && String(body.driver_id) !== ownId) {
          return sendError(res, 403, "Motorista não pode atribuir a viagem a outro motorista.");
        }
        // Motorista não troca veículo nem custo.
        delete body.vehicle_id;
        delete body.cost;
        body.driver_id = ownId;
      } else if (!isManagerRole(role)) {
        return sendError(res, 403, "Permissão insuficiente");
      }
      const travel = await travelService.update(req.params.id, body);
      if (!travel) return sendError(res, 404, "Viagem não encontrada");
      await auditService.log({
        entityType: "travel",
        entityId: travel.id,
        action: "update",
        userId: req.user?.userId,
        userEmail: req.user?.email,
      });
      return res.json(
        role === "motorista"
          ? stripCost(travel as unknown as Record<string, unknown>)
          : travel
      );
    } catch (e) {
      return sendError(res, 400, e instanceof Error ? e.message : "Erro ao atualizar");
    }
  }

  async delete(req: Request, res: Response) {
    try {
      const deleted = await travelService.delete(req.params.id);
      if (!deleted) return sendError(res, 404, "Viagem não encontrada");
      await auditService.log({
        entityType: "travel",
        entityId: req.params.id,
        action: "delete",
        userId: req.user?.userId,
        userEmail: req.user?.email,
      });
      return res.status(204).send();
    } catch (err) {
      console.error("[travel.delete]", err);
      return sendError(res, 500, "Erro ao excluir viagem");
    }
  }

  async cancel(req: Request, res: Response) {
    try {
      const current = await travelService.findById(req.params.id);
      if (!current) return sendError(res, 404, "Viagem não encontrada ou já concluída");
      const role = normalizeRole(req.user?.role ?? "");
      if (role === "motorista") {
        const ownId = await this.ownDriverId(req);
        if (!ownId || String(current.driver_id) !== ownId) {
          return sendError(res, 403, "Motorista só pode cancelar a própria viagem.");
        }
      } else if (!isManagerRole(role)) {
        return sendError(res, 403, "Permissão insuficiente");
      }
      const travel = await travelService.cancel(req.params.id);
      if (!travel) return sendError(res, 404, "Viagem não encontrada ou já concluída");
      return res.json(
        role === "motorista" && travel
          ? stripCost(travel as unknown as Record<string, unknown>)
          : travel
      );
    } catch (err) {
      console.error("[travel.cancel]", err);
      return sendError(res, 500, "Erro ao cancelar viagem");
    }
  }
}

export const travelController = new TravelController();
