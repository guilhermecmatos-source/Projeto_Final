import { Router } from "express";
import { contractController } from "../controllers/contract.controller";
import { authenticate, authorize } from "../middlewares/auth.middleware";

const router = Router();

// Contratos têm CPF de cliente e honorários: só administrador/gestor.
router.use(authenticate, authorize("administrador", "gestor"));

router.get("/templates", (req, res) => contractController.templates(req, res));
router.post("/preview", (req, res) => contractController.preview(req, res));
router.post("/quote", (req, res) => contractController.quote(req, res));
router.get("/", (req, res) => contractController.list(req, res));
router.get("/:id", (req, res) => contractController.get(req, res));
router.post("/", (req, res) => contractController.create(req, res));
router.put("/:id", (req, res) => contractController.update(req, res));
router.post("/:id/send", (req, res) => contractController.send(req, res));
router.post("/:id/sign", (req, res) => contractController.sign(req, res));
router.post("/:id/cancel", (req, res) => contractController.cancel(req, res));

export default router;
