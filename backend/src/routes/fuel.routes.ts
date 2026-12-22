import { Router } from "express";
import { fuelController } from "../controllers/fuel.controller";
import { authenticate, authorize } from "../middlewares/auth.middleware";

const router = Router();

router.use(authenticate);

// Lista: gestor vê tudo; motorista só os próprios (controller filtra).
router.get("/", authorize("administrador", "gestor", "motorista"), (req, res) =>
  fuelController.list(req, res)
);
// Relatórios financeiros de combustível: só administrador/gestor.
router.get("/report", authorize("administrador", "gestor"), (req, res) =>
  fuelController.report(req, res)
);
router.get("/monthly", authorize("administrador", "gestor"), (req, res) =>
  fuelController.monthly(req, res)
);
router.get("/patterns/:vehicleId", authorize("administrador", "gestor"), (req, res) =>
  fuelController.patterns(req, res)
);
router.get("/:id", authorize("administrador", "gestor", "motorista"), (req, res) =>
  fuelController.get(req, res)
);
router.post("/", authorize("administrador", "gestor", "motorista"), (req, res) =>
  fuelController.create(req, res)
);
router.put("/:id", authorize("administrador", "gestor"), (req, res) =>
  fuelController.update(req, res)
);
router.patch("/:id", authorize("administrador", "gestor"), (req, res) =>
  fuelController.update(req, res)
);
router.delete("/:id", authorize("administrador", "gestor"), (req, res) =>
  fuelController.delete(req, res)
);

export default router;
