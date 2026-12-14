import { Router } from "express";
import { aiChatController } from "../controllers/ai-chat.controller";
import { authenticate } from "../middlewares/auth.middleware";

const router = Router();

router.use(authenticate);
router.post("/", (req, res) => aiChatController.chat(req, res));

export default router;
