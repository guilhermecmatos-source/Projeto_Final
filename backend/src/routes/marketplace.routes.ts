import { Router } from "express";
import { authenticate } from "../middlewares/auth.middleware";
import { query } from "../database/connection";
import { Vehicle } from "../models/types";
import { sendError } from "../utils/errors";

const router = Router();

router.use(authenticate);

router.get("/", async (_req, res) => {
  try {
    const vehicles = await query<Vehicle>("SELECT * FROM vehicles ORDER BY created_at DESC");
    const mapped = vehicles.map((v) => {
      const modelLower = `${v.brand} ${v.model}`.toLowerCase();
      const category =
        modelLower.includes("scania") || modelLower.includes("volvo") || modelLower.includes("delivery") || modelLower.includes("atego")
          ? "Pesado"
          : modelLower.includes("sprinter")
            ? "Utilitário"
            : "Leve";

      return {
        id: v.id,
        plate: v.plate,
        brand: v.brand,
        model: v.model,
        year: v.year,
        mileage: Number(v.mileage || 0),
        avgConsumption: v.avg_consumption ? Number(v.avg_consumption) : null,
        autonomyKm: v.autonomy_km ? Number(v.autonomy_km) : null,
        pricePerDay: category === "Pesado" ? 1200 : category === "Utilitário" ? 550 : 320,
        available: v.status === "active",
        category,
      };
    });
    return res.json(mapped);
  } catch (err) {
    console.error("[marketplace.list]", err);
    return sendError(res, 500, "Erro ao listar veículos do marketplace");
  }
});

export default router;
