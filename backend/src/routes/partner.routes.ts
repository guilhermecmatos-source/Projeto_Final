import { Router } from "express";
import { partnerController } from "../controllers/partner.controller";
import { authenticate, authorize } from "../middlewares/auth.middleware";

const router = Router();

// Parceiros têm CNPJ/contato comercial: só administrador/gestor.
router.use(authenticate, authorize("administrador", "gestor"));

router.get("/", (req, res) => partnerController.list(req, res));
router.post("/tickets", (req, res) => partnerController.createTicket(req, res));
router.get("/:id", (req, res) => partnerController.get(req, res));
router.post("/:id/messages", (req, res) => partnerController.messages(req, res));
router.post("/", (req, res) => partnerController.create(req, res));

export default router;
