import { Request, Response } from "express";
import { authService } from "../services/auth.service";
import {
  AUTH_COOKIE_NAME,
  getAuthCookieOptions,
} from "../middlewares/auth.middleware";
import { sendError } from "../utils/errors";

export class AuthController {
  async login(req: Request, res: Response) {
    try {
      const { email, password } = req.body ?? {};
      if (!email || !password) {
        return sendError(res, 400, "E-mail e senha são obrigatórios.");
      }
      const result = await authService.login(String(email).trim().toLowerCase(), String(password));
      // Cookie HttpOnly para autenticar <img src> e downloads de uploads.
      res.cookie(AUTH_COOKIE_NAME, result.token, {
        ...getAuthCookieOptions(),
        maxAge: 8 * 60 * 60 * 1000,
      });
      return res.json(result);
    } catch (err) {
      const message = err instanceof Error ? err.message : "";
      const sqlMessage =
        err && typeof err === "object" && "sqlMessage" in err
          ? String((err as { sqlMessage?: string }).sqlMessage)
          : "";

      if (message === "INVALID_CREDENTIALS") {
        return sendError(res, 401, "Credenciais inválidas.");
      }
      if (message === "PENDING_APPROVAL") {
        return sendError(res, 403, "Sua conta está aguardando aprovação do administrador.");
      }
      if (message === "ACCOUNT_INACTIVE") {
        return sendError(res, 403, "Conta inativa ou não autorizada.");
      }

      if (
        message.includes("ECONNREFUSED") ||
        message.includes("ER_ACCESS_DENIED") ||
        message.includes("ER_BAD_DB_ERROR") ||
        message.includes("connect") ||
        sqlMessage.includes("Access denied")
      ) {
        console.error("[auth/login] Database error:", err);
        return sendError(
          res,
          503,
          "Banco de dados indisponível. Verifique MySQL e execute: npm run db:migrate"
        );
      }
      console.error("[auth/login]", err);
      return sendError(
        res,
        500,
        "Erro no servidor ao autenticar. Reinicie o backend e tente novamente."
      );
    }
  }

  async register(req: Request, res: Response) {
    try {
      const { name, email, password, role } = req.body ?? {};
      if (!name || !email || !password) {
        return sendError(res, 400, "Nome, e-mail e senha são obrigatórios.");
      }
      const user = await authService.register(
        String(name),
        String(email),
        String(password),
        role ? String(role) : undefined
      );
      return res.status(201).json({
        message: "Solicitação enviada. Aguarde aprovação do administrador.",
        user,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Falha no cadastro.";
      const status = msg.includes("já cadastrado") ? 409 : 400;
      return sendError(res, status, msg);
    }
  }

  async createAttendant(req: Request, res: Response) {
    try {
      const { name, email, password } = req.body ?? {};
      const user = await authService.createAttendant(String(name || ""), String(email || ""), String(password || ""));
      return res.status(201).json(user);
    } catch (err) {
      return sendError(res, 400, err instanceof Error ? err.message : "Falha ao criar gestor.");
    }
  }

  logout(_req: Request, res: Response) {
    res.clearCookie(AUTH_COOKIE_NAME, getAuthCookieOptions());
    return res.json({ message: "Logged out successfully" });
  }

  async me(req: Request, res: Response) {
    try {
      if (!req.user) return sendError(res, 401, "Unauthorized");
      const profile = await authService.getProfile(req.user.userId);
      if (!profile) return sendError(res, 401, "Usuário inativo ou não encontrado.");
      return res.json({ user: profile });
    } catch (err) {
      console.error("[auth/me]", err);
      return sendError(res, 500, "Erro ao validar sessão.");
    }
  }
}

export const authController = new AuthController();
