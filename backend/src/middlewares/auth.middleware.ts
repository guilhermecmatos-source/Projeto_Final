import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import { UserRole } from "../models/types";
import { normalizeRole, FleetUserRole } from "../utils/validators";
import { getJwtSecret } from "../config/env";

export const AUTH_COOKIE_NAME = "fleet_token";

export interface AuthPayload {
  userId: string;
  email: string;
  role: UserRole;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthPayload;
    }
  }
}

function readCookie(req: Request, name: string): string | null {
  const header = req.headers.cookie;
  if (!header) return null;
  for (const part of header.split(";")) {
    const separator = part.indexOf("=");
    if (separator < 0) continue;
    const key = part.slice(0, separator).trim();
    if (key !== name) continue;
    const value = part.slice(separator + 1).trim();
    if (!value) return null;
    try {
      return decodeURIComponent(value);
    } catch {
      return value;
    }
  }
  return null;
}

/** Token Bearer no header ou cookie HttpOnly `fleet_token` (imagens em <img>). */
export function getRequestToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (header?.startsWith("Bearer ")) {
    const token = header.slice(7).trim();
    if (token) return token;
  }
  return readCookie(req, AUTH_COOKIE_NAME);
}

export function getAuthCookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
  };
}

export function authenticate(
  req: Request,
  res: Response,
  next: NextFunction
) {
  const token = getRequestToken(req);
  if (!token) {
    return res.status(401).json({ error: "Token not provided" });
  }

  try {
    const payload = jwt.verify(token, getJwtSecret()) as AuthPayload;
    req.user = payload;
    next();
  } catch {
    return res.status(401).json({ error: "Invalid or expired token" });
  }
}

export function authorize(...roles: (UserRole | FleetUserRole | string)[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({ error: "Unauthorized" });
    }
    if (roles.length > 0) {
      const allowed = new Set(roles.map((r) => normalizeRole(String(r))));
      const userRole = normalizeRole(req.user.role);
      if (!allowed.has(userRole)) {
        return res.status(403).json({ error: "Permissão insuficiente" });
      }
    }
    next();
  };
}
