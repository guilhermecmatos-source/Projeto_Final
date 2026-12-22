import crypto from "crypto";
import { query } from "../database/connection";
import { Maintenance, MaintenanceType } from "../models/types";
import { predictiveService } from "../ai/predictive.service";
import { toMysqlDatetime, validateDate } from "../utils/validators";

export class MaintenanceService {
  async findAll() {
    return query<Maintenance & { vehicle_plate: string }>(
      `SELECT m.*, v.plate as vehicle_plate FROM maintenances m
       JOIN vehicles v ON v.id = m.vehicle_id
       ORDER BY m.scheduled_at DESC`
    );
  }

  async findById(id: string) {
    const rows = await query<Maintenance & { vehicle_plate: string }>(
      `SELECT m.*, v.plate as vehicle_plate FROM maintenances m
       JOIN vehicles v ON v.id = m.vehicle_id
       WHERE m.id = $1`,
      [id]
    );
    return rows[0] || null;
  }

  validatePayload(data: {
    vehicle_id?: string;
    type?: string;
    description?: string;
    cost?: number;
    scheduled_at?: string;
  }): string | null {
    const types = ["preventive", "corrective", "predictive", "occurrence"];
    if (!data.vehicle_id?.trim()) return "Veículo é obrigatório.";
    if (!data.type || !types.includes(data.type)) return "Tipo de manutenção inválido.";
    if (!data.description?.trim()) return "Descrição é obrigatória.";
    if (data.description.trim().length > 2000) return "Descrição muito longa.";
    if (data.cost !== undefined && data.cost !== null &&
        (!Number.isFinite(Number(data.cost)) || Number(data.cost) < 0)) {
      return "Custo deve ser um número maior ou igual a zero.";
    }
    const d = validateDate(data.scheduled_at ?? "", "Data agendada");
    if (!d.valid) return d.message ?? "Data agendada inválida.";
    return null;
  }

  async create(data: {
    vehicle_id: string;
    type: MaintenanceType;
    description: string;
    cost?: number;
    scheduled_at: string;
  }) {
    const err = this.validatePayload(data);
    if (err) throw new Error(err);
    const vehicles = await query<{ id: string }>(
      "SELECT id FROM vehicles WHERE id = $1 LIMIT 1",
      [data.vehicle_id]
    );
    if (!vehicles[0]) throw new Error("Veículo não encontrado.");
    const formattedDate = toMysqlDatetime(data.scheduled_at);
    const maintenanceId = crypto.randomUUID();
    const rows = await query<Maintenance>(
      `INSERT INTO maintenances (id, vehicle_id, type, description, cost, scheduled_at)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
      [maintenanceId, data.vehicle_id, data.type, data.description, data.cost || 0, formattedDate]
    );

    if (data.type === "preventive") {
      await query(
        "UPDATE vehicles SET status = 'maintenance' WHERE id = $1",
        [data.vehicle_id]
      );
    }

    return rows[0];
  }

  async update(
    id: string,
    data: Partial<{
      vehicle_id: string;
      type: MaintenanceType;
      description: string;
      cost: number;
      scheduled_at: string;
    }>
  ) {
    const current = await this.findById(id);
    if (!current) return null;
    const merged = {
      vehicle_id: data.vehicle_id ?? current.vehicle_id,
      type: data.type ?? current.type,
      description: data.description ?? current.description,
      cost: data.cost ?? Number(current.cost),
      scheduled_at: data.scheduled_at ?? new Date(current.scheduled_at).toISOString(),
    };
    const err = this.validatePayload(merged);
    if (err) throw new Error(err);
    const vehicles = await query<{ id: string }>(
      "SELECT id FROM vehicles WHERE id = $1 LIMIT 1",
      [merged.vehicle_id]
    );
    if (!vehicles[0]) throw new Error("Veículo não encontrado.");
    await query(
      `UPDATE maintenances SET
        vehicle_id = COALESCE($2, vehicle_id),
        type = COALESCE($3, type),
        description = COALESCE($4, description),
        cost = COALESCE($5, cost),
        scheduled_at = COALESCE($6, scheduled_at)
       WHERE id = $1`,
      [
        id,
        data.vehicle_id,
        data.type,
        data.description?.trim(),
        data.cost !== undefined ? Number(data.cost) : undefined,
        data.scheduled_at ? toMysqlDatetime(data.scheduled_at) : undefined,
      ]
    );
    return this.findById(id);
  }

  async delete(id: string) {
    const rows = await query("DELETE FROM maintenances WHERE id = $1 RETURNING id", [id]);
    return rows.length > 0;
  }

  async complete(id: string) {
    const rows = await query<Maintenance>(
      `UPDATE maintenances SET completed_at = NOW(), alert_sent = false
       WHERE id = $1 RETURNING *`,
      [id]
    );
    if (rows[0]) {
      await query(
        "UPDATE vehicles SET status = 'active', updated_at = NOW() WHERE id = $1",
        [rows[0].vehicle_id]
      );
    }
    return rows[0] || null;
  }

  async getAlerts() {
    const pending = await query<Maintenance & { vehicle_plate: string }>(
      `SELECT m.*, v.plate as vehicle_plate, v.mileage as vehicle_mileage FROM maintenances m
       JOIN vehicles v ON v.id = m.vehicle_id
       WHERE m.completed_at IS NULL
       ORDER BY m.scheduled_at ASC
       LIMIT 20`
    );

    const maintenanceVehicles = await query<{ plate: string; status: string }>(
      `SELECT plate, status FROM vehicles WHERE status = 'maintenance'`
    );

    const predictive = await predictiveService.generateAllAlerts();

    return {
      pending,
      maintenanceVehicles,
      predictive,
      count: pending.length + maintenanceVehicles.length,
    };
  }

  async emitAlerts() {
    const result = await this.getAlerts();
    const dueSoon = result.pending.filter(
      (m) => new Date(m.scheduled_at) <= new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
    );
    for (const m of dueSoon) {
      if (!m.alert_sent) {
        await query("UPDATE maintenances SET alert_sent = true WHERE id = $1", [m.id]);
      }
    }
    return { ...result, pendingMaintenance: dueSoon.length };
  }
}

export const maintenanceService = new MaintenanceService();
