import { Router } from "express";
import { reportsController } from "../controllers/reports.controller";
import { authenticate, authorize } from "../middlewares/auth.middleware";

const router = Router();

router.use(authenticate, authorize("administrador", "gestor"));
router.get("/", (req, res) => reportsController.summary(req, res));

export default router;
