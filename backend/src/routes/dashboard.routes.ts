import { Router } from "express";
import { dashboardController } from "../controllers/dashboard.controller";
import { authenticate, authorize } from "../middlewares/auth.middleware";

const router = Router();

router.use(authenticate);
router.get("/", (req, res) => dashboardController.index(req, res));
// Analytics executivo (receita/margem): só administrador/gestor.
router.get("/analytics", authorize("administrador", "gestor"), (req, res) =>
  dashboardController.analytics(req, res)
);

export default router;
