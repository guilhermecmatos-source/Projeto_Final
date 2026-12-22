import { Router } from "express";
import { maintenanceController } from "../controllers/maintenance.controller";
import { authenticate, authorize } from "../middlewares/auth.middleware";

const router = Router();

// Manutenção tem custo: leitura e escrita só administrador/gestor.
router.use(authenticate, authorize("administrador", "gestor"));

router.get("/", (req, res) => maintenanceController.list(req, res));
router.get("/alerts", (req, res) => maintenanceController.alerts(req, res));
router.get("/:id", (req, res) => maintenanceController.get(req, res));
router.post("/", (req, res) => maintenanceController.create(req, res));
router.put("/:id", (req, res) => maintenanceController.update(req, res));
router.patch("/:id", (req, res) => maintenanceController.update(req, res));
router.patch("/:id/complete", (req, res) => maintenanceController.complete(req, res));
router.delete("/:id", (req, res) => maintenanceController.delete(req, res));

export default router;
