import { Router } from "express";
import { telemetryController } from "../controllers/telemetry.controller";
import { authenticate, authorize } from "../middlewares/auth.middleware";

const router = Router();

router.use(authenticate, authorize("administrador", "gestor"));
router.get("/alerts", (req, res) => telemetryController.alerts(req, res));
router.get("/alerts/history", (req, res) => telemetryController.history(req, res));
router.post("/alerts/simulate", (req, res) => telemetryController.simulate(req, res));

export default router;
