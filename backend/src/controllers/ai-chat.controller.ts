import { Request, Response } from "express";
import { aiChatService } from "../services/ai-chat.service";
import { sendError } from "../utils/errors";

export class AiChatController {
  async chat(req: Request, res: Response) {
    try {
      const { messages, activeModule, vehicleContext } = req.body ?? {};
      if (!Array.isArray(messages) || messages.length === 0) {
        return sendError(res, 400, "messages é obrigatório.");
      }
      const result = await aiChatService.reply(
        messages,
        typeof activeModule === "string" ? activeModule : "dashboard",
        vehicleContext
      );
      return res.json(result);
    } catch (err) {
      console.error("[ai-chat]", err);
      return sendError(res, 500, "Erro ao processar resposta do FleetAI Copilot");
    }
  }
}

export const aiChatController = new AiChatController();
