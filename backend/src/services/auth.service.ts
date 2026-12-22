import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { query } from "../database/connection";
import { User, UserRole } from "../models/types";
import { AuthPayload } from "../middlewares/auth.middleware";
import crypto from "crypto";
import { normalizeRole, validateEmail, validateStrongPassword } from "../utils/validators";
import { getJwtSecret } from "../config/env";

const SELF_REGISTER_ALLOWED_ROLES = new Set(["solicitante", "motorista"]);

export class AuthService {
  async login(email: string, password: string) {
    const normalizedEmail = email.trim().toLowerCase();
    const users = await query<User>(
      "SELECT * FROM users WHERE email = $1 LIMIT 1",
      [normalizedEmail]
    );
    if (users.length === 0) {
      throw new Error("INVALID_CREDENTIALS");
    }

    const user = users[0];
    const hash = String(user.password_hash ?? "");
    const valid = await bcrypt.compare(password, hash);
    if (!valid) {
      throw new Error("INVALID_CREDENTIALS");
    }

    const status = user.status ?? "approved";
    if (status === "pending") {
      throw new Error("PENDING_APPROVAL");
    }
    if (status !== "approved" && status !== "ativo") {
      throw new Error("ACCOUNT_INACTIVE");
    }

    const role = normalizeRole(user.role);
    const payload: AuthPayload = {
      userId: user.id,
      email: user.email,
      role: role as UserRole,
    };

    const token = jwt.sign(payload, getJwtSecret(), {
      expiresIn: "8h",
      jwtid: crypto.randomUUID(),
    });

    return {
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role,
        status: "ativo" as const,
      },
    };
  }

  async register(name: string, email: string, password: string, requestedRole = "solicitante") {
    const trimmedName = name.trim();
    if (!trimmedName) {
      throw new Error("Nome é obrigatório.");
    }
    const emailCheck = validateEmail(email);
    if (!emailCheck.valid) {
      throw new Error(emailCheck.message ?? "E-mail inválido.");
    }
    const pwCheck = validateStrongPassword(password ?? "");
    if (!pwCheck.valid) {
      throw new Error(pwCheck.message ?? "Senha fraca.");
    }

    const normalizedEmail = email.trim().toLowerCase();
    const existing = await query<{ id: string }>(
      "SELECT id FROM users WHERE email = $1 LIMIT 1",
      [normalizedEmail]
    );
    if (existing.length > 0) {
      throw new Error("E-mail já cadastrado.");
    }

    const normalizedRequested = normalizeRole(requestedRole);
    const safeRole: UserRole = SELF_REGISTER_ALLOWED_ROLES.has(normalizedRequested)
      ? normalizedRequested
      : "solicitante";

    const hash = await bcrypt.hash(password, 10);
    const status = "pending";
    await query(
      `INSERT INTO users (name, email, password_hash, role, status)
       VALUES ($1, $2, $3, $4, $5)`,
      [trimmedName, normalizedEmail, hash, safeRole, status]
    );
    const rows = await query<User>(
      "SELECT id, name, email, role, status FROM users WHERE email = $1 LIMIT 1",
      [normalizedEmail]
    );
    return rows[0];
  }

  async createAttendant(name: string, email: string, password: string) {
    const trimmedName = name.trim();
    const emailCheck = validateEmail(email);
    const pwCheck = validateStrongPassword(password ?? "");
    if (!trimmedName || !emailCheck.valid || !pwCheck.valid) {
      throw new Error(pwCheck.message ?? "Dados inválidos para criação de gestor.");
    }
    const normalizedEmail = email.trim().toLowerCase();
    const existing = await query<{ id: string }>(
      "SELECT id FROM users WHERE email = $1 LIMIT 1",
      [normalizedEmail]
    );
    if (existing.length > 0) {
      throw new Error("E-mail já cadastrado.");
    }
    const hash = await bcrypt.hash(password, 10);
    await query(
      `INSERT INTO users (name, email, password_hash, role, status)
       VALUES ($1, $2, $3, 'gestor', 'approved')`,
      [trimmedName, normalizedEmail, hash]
    );
    const rows = await query<User>(
      "SELECT id, name, email, role, status FROM users WHERE email = $1 LIMIT 1",
      [normalizedEmail]
    );
    return rows[0];
  }

  async getProfile(userId: string) {
    const rows = await query<User>(
      "SELECT id, name, email, role, status, cpf, rg, cargo, unidade FROM users WHERE id = $1 LIMIT 1",
      [userId]
    );
    const user = rows[0];
    if (!user) return null;
    const status = user.status ?? "approved";
    if (status !== "approved" && status !== "ativo") return null;
    return {
      id: user.id,
      name: user.name,
      email: user.email,
      role: normalizeRole(user.role),
      status: "ativo" as const,
      cpf: user.cpf ?? null,
      rg: user.rg ?? null,
      cargo: user.cargo ?? null,
      unidade: user.unidade ?? null,
    };
  }
}

export const authService = new AuthService();
