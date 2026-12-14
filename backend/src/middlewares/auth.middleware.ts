import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import { UserRole } from "../models/types";
import { normalizeRole, FleetUserRole } from "../utils/validators";
import { getJwtSecret } from "../config/env";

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

export function authenticate(
  req: Request,
  res: Response,
  next: NextFunction
) {
  const header = req.headers.authorization;
  if (!header?.startsWith("Bearer ")) {
    return res.status(401).json({ error: "Token not provided" });
  }

  const token = header.slice(7).trim();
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
