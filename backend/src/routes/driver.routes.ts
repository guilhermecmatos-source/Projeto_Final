import { Router } from "express";
import { driverController } from "../controllers/driver.controller";
import { authenticate, authorize } from "../middlewares/auth.middleware";

const router = Router();

router.use(authenticate);

// Leitura: gestor vê tudo com documentos; motorista só o próprio sanitizado.
router.get("/", authorize("administrador", "gestor", "motorista"), (req, res) =>
  driverController.list(req, res)
);
router.get("/:id/score", authorize("administrador", "gestor", "motorista"), (req, res) =>
  driverController.score(req, res)
);
router.get("/:id", authorize("administrador", "gestor", "motorista"), (req, res) =>
  driverController.get(req, res)
);
router.post("/", authorize("administrador", "gestor"), (req, res) =>
  driverController.create(req, res)
);
router.put("/:id", authorize("administrador", "gestor"), (req, res) =>
  driverController.update(req, res)
);
router.delete("/:id", authorize("administrador"), (req, res) => driverController.delete(req, res));

export default router;
