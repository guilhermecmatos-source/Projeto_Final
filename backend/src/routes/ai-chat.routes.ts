import { Router } from "express";
import { aiChatController } from "../controllers/ai-chat.controller";
import { authenticate, authorize } from "../middlewares/auth.middleware";

const router = Router();

// ai-chat responde com custos/faturamento: só administrador/gestor.
router.use(authenticate, authorize("administrador", "gestor"));
router.post("/", (req, res) => aiChatController.chat(req, res));

export default router;
