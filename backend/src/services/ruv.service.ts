import crypto from "crypto";
import { query } from "../database/connection";
import { auditService } from "./audit.service";

export type RuvStatus = "pendente" | "aprovado" | "rejeitado" | "em_andamento" | "concluido";

export interface RuvRequest {
  id: string;
  requester_id: string;
  auth_number?: string | null;
  requester_name?: string | null;
  origin: string;
  destination: string;
  purpose: string;
  status: RuvStatus;
  passengers: number;
  descricao?: string | null;
  quantidade?: number;
  time_from?: string | null;
  time_to?: string | null;
  vehicle_type?: string | null;
  authorization_ref?: string | null;
  fuel_type?: string | null;
  route_change?: boolean | number;
  alt_destination?: string | null;
  alt_objective?: string | null;
  justification?: string | null;
  approved_by?: string | null;
  rejected_by?: string | null;
  vehicle_id?: string | null;
  driver_id?: string | null;
  vehicle_plate?: string | null;
  driver_name?: string | null;
  created_at: Date;
  updated_at: Date;
}

export class RuvService {
  async findAll(status?: string) {
    let sql = `SELECT r.*,
        COALESCE(r.requester_name, u.name) as requester_name,
        v.plate as vehicle_plate,
        d.name as driver_name
      FROM ruv_requests r
      JOIN users u ON u.id = r.requester_id
      LEFT JOIN vehicles v ON v.id = r.vehicle_id
      LEFT JOIN drivers d ON d.id = r.driver_id`;
    const params: string[] = [];
    if (status) {
      sql += " WHERE r.status = ?";
      params.push(status);
    }
    sql += " ORDER BY r.created_at DESC";
    return query<RuvRequest>(sql, params.length ? params : undefined);
  }

  /** Lista apenas as solicitações do próprio requisitante. */
  async findAllForRequester(requesterId: string, status?: string) {
    let sql = `SELECT r.*,
        COALESCE(r.requester_name, u.name) as requester_name,
        v.plate as vehicle_plate,
        d.name as driver_name
      FROM ruv_requests r
      JOIN users u ON u.id = r.requester_id
      LEFT JOIN vehicles v ON v.id = r.vehicle_id
      LEFT JOIN drivers d ON d.id = r.driver_id
      WHERE r.requester_id = ?`;
    const params: string[] = [requesterId];
    if (status) {
      sql += " AND r.status = ?";
      params.push(status);
    }
    sql += " ORDER BY r.created_at DESC";
    return query<RuvRequest>(sql, params);
  }

  async findById(id: string) {
    const rows = await query<RuvRequest>(
      `SELECT r.*,
        COALESCE(r.requester_name, u.name) as requester_name,
        v.plate as vehicle_plate,
        d.name as driver_name
       FROM ruv_requests r
       JOIN users u ON u.id = r.requester_id
       LEFT JOIN vehicles v ON v.id = r.vehicle_id
       LEFT JOIN drivers d ON d.id = r.driver_id
       WHERE r.id = $1`,
      [id]
    );
    return rows[0] || null;
  }

  async create(data: {
    requester_id: string;
    requester_name?: string;
    auth_number?: string;
    origin: string;
    destination: string;
    purpose: string;
    passengers?: number;
    descricao?: string;
    quantidade?: number;
    time_from?: string;
    time_to?: string;
    vehicle_type?: string;
    authorization_ref?: string;
    fuel_type?: string;
    route_change?: boolean | string;
    alt_destination?: string;
    alt_objective?: string;
    vehicle_id?: string;
    driver_id?: string;
  }) {
    if (!data.origin?.trim() || !data.destination?.trim() || !data.purpose?.trim()) {
      throw new Error("Origem, destino e finalidade são obrigatórios.");
    }

    let resolvedVehicleId: string | null = null;
    if (data.vehicle_id?.trim()) {
      const vRows = await query<{ id: string }>(
        "SELECT id FROM vehicles WHERE id = $1 LIMIT 1",
        [data.vehicle_id.trim()]
      );
      if (vRows[0]) resolvedVehicleId = vRows[0].id;
    }

    let resolvedDriverId: string | null = null;
    if (data.driver_id?.trim()) {
      const dRows = await query<{ id: string }>(
        "SELECT id FROM drivers WHERE id = $1 LIMIT 1",
        [data.driver_id.trim()]
      );
      if (dRows[0]) resolvedDriverId = dRows[0].id;
    }

    const id = crypto.randomUUID();
    const qty = Math.max(1, Number(data.quantidade ?? data.passengers ?? 1) || 1);
    const routeChange = data.route_change === true || data.route_change === "true" || data.route_change === "on" ? 1 : 0;

    await query(
      `INSERT INTO ruv_requests (
        id, requester_id, auth_number, requester_name, origin, destination, purpose,
        passengers, status, descricao, quantidade, time_from, time_to, vehicle_type,
        authorization_ref, fuel_type, route_change, alt_destination, alt_objective,
        vehicle_id, driver_id
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'pendente', $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20)`,
      [
        id,
        data.requester_id,
        data.auth_number?.trim() || null,
        data.requester_name?.trim() || null,
        data.origin.trim(),
        data.destination.trim(),
        data.purpose.trim(),
        qty,
        data.descricao?.trim() || "",
        qty,
        data.time_from?.trim() || null,
        data.time_to?.trim() || null,
        data.vehicle_type?.trim() || null,
        data.authorization_ref?.trim() || null,
        data.fuel_type?.trim() || null,
        routeChange,
        data.alt_destination?.trim() || null,
        data.alt_objective?.trim() || null,
        resolvedVehicleId,
        resolvedDriverId,
      ]
    );
    return (await this.findById(id))!;
  }

  async approve(id: string, approverId: string, justification?: string) {
    await query(
      `UPDATE ruv_requests SET status = 'aprovado', approved_by = $2, justification = COALESCE($3, justification), updated_at = NOW() WHERE id = $1`,
      [id, approverId, justification ?? null]
    );
    return this.findById(id);
  }

  async reject(id: string, rejectorId: string, justification: string) {
    if (!justification?.trim()) throw new Error("Justificativa obrigatória para rejeição.");
    await query(
      `UPDATE ruv_requests SET status = 'rejeitado', rejected_by = $2, justification = $3, updated_at = NOW() WHERE id = $1`,
      [id, rejectorId, justification.trim()]
    );
    return this.findById(id);
  }

  async updateStatus(id: string, status: RuvStatus, userId: string, userEmail?: string) {
    await query(`UPDATE ruv_requests SET status = $2, updated_at = NOW() WHERE id = $1`, [
      id,
      status,
    ]);
    await auditService.log({
      entityType: "ruv_request",
      entityId: id,
      action: "update",
      userId,
      userEmail,
      details: `status=${status}`,
    });
    return this.findById(id);
  }
}

export const ruvService = new RuvService();
