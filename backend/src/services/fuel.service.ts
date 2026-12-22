import crypto from "crypto";
import { query } from "../database/connection";
import { FuelRecord } from "../models/types";
import { predictiveService } from "../ai/predictive.service";
import { validatePositiveNumber } from "../utils/validators";

const SUSPICIOUS_LITERS = 120;
const MONTH_LABELS = [
  "Jan", "Fev", "Mar", "Abr", "Mai", "Jun",
  "Jul", "Ago", "Set", "Out", "Nov", "Dez",
];

export class FuelService {
  async findAll() {
    return query<FuelRecord & { vehicle_plate: string; driver_name?: string | null }>(
      `SELECT f.*, v.plate as vehicle_plate, d.name as driver_name
       FROM fuel_records f
       JOIN vehicles v ON v.id = f.vehicle_id
       LEFT JOIN drivers d ON d.id = f.driver_id
       ORDER BY f.filled_at DESC`
    );
  }

  async findById(id: string) {
    const rows = await query<FuelRecord & { vehicle_plate: string; driver_name?: string | null }>(
      `SELECT f.*, v.plate as vehicle_plate, d.name as driver_name
       FROM fuel_records f
       JOIN vehicles v ON v.id = f.vehicle_id
       LEFT JOIN drivers d ON d.id = f.driver_id
       WHERE f.id = $1`,
      [id]
    );
    return rows[0] || null;
  }

  async create(data: {
    vehicle_id: string;
    driver_id?: string;
    liters: number;
    cost: number;
    mileage_at_fill: number;
    station?: string;
    filled_at?: string;
    receipt_url?: string;
  }) {
    const litersCheck = validatePositiveNumber(data.liters, "Litros");
    if (!litersCheck.valid) throw new Error(litersCheck.message);
    const costCheck = validatePositiveNumber(data.cost, "Valor");
    if (!costCheck.valid) throw new Error(costCheck.message);
    const mileageCheck = validatePositiveNumber(data.mileage_at_fill, "Odômetro", true);
    if (!mileageCheck.valid) throw new Error(mileageCheck.message);

    if (!data.vehicle_id?.trim()) throw new Error("Veículo é obrigatório.");
    if (data.station && data.station.trim().length > 255) {
      throw new Error("Posto deve ter no máximo 255 caracteres.");
    }
    if (data.filled_at && Number.isNaN(new Date(data.filled_at).getTime())) {
      throw new Error("Data do abastecimento inválida.");
    }
    const vehicles = await query<{ id: string }>(
      "SELECT id FROM vehicles WHERE id = $1 LIMIT 1",
      [data.vehicle_id]
    );
    if (!vehicles[0]) {
      throw new Error("Veículo não encontrado.");
    }
    if (data.driver_id) {
      const drivers = await query<{ id: string }>(
        "SELECT id FROM drivers WHERE id = $1 LIMIT 1",
        [data.driver_id]
      );
      if (!drivers[0]) throw new Error("Motorista não encontrado.");
    }

    const id = crypto.randomUUID();
    const suspicious = Number(data.liters) > SUSPICIOUS_LITERS;

    const rows = await query<FuelRecord>(
      `INSERT INTO fuel_records (id, vehicle_id, driver_id, liters, cost, mileage_at_fill, station, filled_at, suspicious, receipt_url)
       VALUES ($1, $2, $3, $4, $5, $6, $7, COALESCE($8, NOW()), $9, $10) RETURNING *`,
      [
        id,
        data.vehicle_id,
        data.driver_id || null,
        Number(data.liters),
        Number(data.cost),
        Number(data.mileage_at_fill),
        data.station?.trim() || null,
        data.filled_at || null,
        suspicious,
        data.receipt_url || null,
      ]
    );

    await query(
      "UPDATE vehicles SET mileage = $2, updated_at = NOW() WHERE id = $1 AND mileage < $2",
      [data.vehicle_id, Number(data.mileage_at_fill)]
    );

    return rows[0];
  }

  async update(
    id: string,
    data: Partial<{
      vehicle_id: string;
      driver_id: string | null;
      liters: number;
      cost: number;
      mileage_at_fill: number;
      station: string;
      filled_at: string;
      receipt_url: string;
    }>
  ) {
    const current = await this.findById(id);
    if (!current) return null;
    const liters = data.liters !== undefined ? Number(data.liters) : Number(current.liters);
    const cost = data.cost !== undefined ? Number(data.cost) : Number(current.cost);
    const mileage =
      data.mileage_at_fill !== undefined
        ? Number(data.mileage_at_fill)
        : Number(current.mileage_at_fill);
    const litersCheck = validatePositiveNumber(liters, "Litros");
    if (!litersCheck.valid) throw new Error(litersCheck.message);
    const costCheck = validatePositiveNumber(cost, "Valor");
    if (!costCheck.valid) throw new Error(costCheck.message);
    const mileageCheck = validatePositiveNumber(mileage, "Odômetro", true);
    if (!mileageCheck.valid) throw new Error(mileageCheck.message);
    if (data.filled_at && Number.isNaN(new Date(data.filled_at).getTime())) {
      throw new Error("Data do abastecimento inválida.");
    }
    const vehicleId = data.vehicle_id ?? current.vehicle_id;
    const vehicles = await query<{ id: string }>(
      "SELECT id FROM vehicles WHERE id = $1 LIMIT 1",
      [vehicleId]
    );
    if (!vehicles[0]) throw new Error("Veículo não encontrado.");
    const driverId = data.driver_id !== undefined ? data.driver_id : current.driver_id;
    if (driverId) {
      const drivers = await query<{ id: string }>(
        "SELECT id FROM drivers WHERE id = $1 LIMIT 1",
        [driverId]
      );
      if (!drivers[0]) throw new Error("Motorista não encontrado.");
    }
    await query(
      `UPDATE fuel_records SET
        vehicle_id = $2,
        driver_id = $3,
        liters = $4,
        cost = $5,
        mileage_at_fill = $6,
        station = COALESCE($7, station),
        filled_at = COALESCE($8, filled_at),
        suspicious = $9,
        receipt_url = COALESCE($10, receipt_url)
       WHERE id = $1`,
      [
        id,
        vehicleId,
        driverId || null,
        liters,
        cost,
        mileage,
        data.station?.trim() || undefined,
        data.filled_at || undefined,
        liters > SUSPICIOUS_LITERS,
        data.receipt_url || undefined,
      ]
    );
    return this.findById(id);
  }

  async delete(id: string) {
    const rows = await query("DELETE FROM fuel_records WHERE id = $1 RETURNING id", [id]);
    return rows.length > 0;
  }

  async getReport(vehicleId?: string) {
    const filter = vehicleId ? "WHERE f.vehicle_id = $1" : "";
    const params = vehicleId ? [vehicleId] : [];

    const summary = await query<{
      total_liters: string;
      total_cost: string;
      fill_count: string;
      suspicious_count: string;
    }>(
      `SELECT
        CAST(COALESCE(SUM(liters), 0) AS CHAR) as total_liters,
        CAST(COALESCE(SUM(cost), 0) AS CHAR) as total_cost,
        CAST(COUNT(*) AS CHAR) as fill_count,
        CAST(SUM(CASE WHEN suspicious = 1 THEN 1 ELSE 0 END) AS CHAR) as suspicious_count
       FROM fuel_records f ${filter}`,
      params
    );

    const byVehicle = await query(
      `SELECT v.plate, SUM(f.liters) as liters, SUM(f.cost) as cost, COUNT(*) as fills
       FROM fuel_records f JOIN vehicles v ON v.id = f.vehicle_id
       ${vehicleId ? "WHERE f.vehicle_id = $1" : ""}
       GROUP BY v.plate ORDER BY cost DESC`,
      params
    );

    return { summary: summary[0], byVehicle };
  }

  async getMonthly(plate?: string) {
    const cleanPlate = plate?.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
    const sql = cleanPlate
      ? `SELECT MONTH(f.filled_at) as m,
                CAST(COALESCE(SUM(f.cost), 0) AS CHAR) as cost,
                CAST(COALESCE(SUM(f.liters), 0) AS CHAR) as liters,
                CAST(COUNT(*) AS CHAR) as fills
         FROM fuel_records f
         JOIN vehicles v ON v.id = f.vehicle_id
         WHERE REPLACE(UPPER(v.plate), '-', '') = $1
         GROUP BY MONTH(f.filled_at)`
      : `SELECT MONTH(f.filled_at) as m,
                CAST(COALESCE(SUM(f.cost), 0) AS CHAR) as cost,
                CAST(COALESCE(SUM(f.liters), 0) AS CHAR) as liters,
                CAST(COUNT(*) AS CHAR) as fills
         FROM fuel_records f
         GROUP BY MONTH(f.filled_at)`;

    const rows = await query<{ m: number; cost: string; liters: string; fills: string }>(
      sql,
      cleanPlate ? [cleanPlate] : undefined
    );

    const byMonth = new Map<number, { cost: number; liters: number; fills: number }>();
    for (const r of rows) {
      byMonth.set(Number(r.m), {
        cost: parseFloat(r.cost || "0"),
        liters: parseFloat(r.liters || "0"),
        fills: parseInt(r.fills || "0", 10),
      });
    }

    return MONTH_LABELS.map((month, idx) => {
      const entry = byMonth.get(idx + 1);
      return {
        month,
        cost: entry?.cost ?? 0,
        liters: entry?.liters ?? 0,
        fills: entry?.fills ?? 0,
      };
    });
  }

  async detectPatterns(vehicleId: string) {
    return predictiveService.detectSuspiciousFuel(vehicleId);
  }
}

export const fuelService = new FuelService();
