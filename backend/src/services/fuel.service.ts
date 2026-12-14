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

    const vehicles = await query<{ id: string }>(
      "SELECT id FROM vehicles WHERE id = $1 LIMIT 1",
      [data.vehicle_id]
    );
    if (!vehicles[0]) {
      throw new Error("Veículo não encontrado.");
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
