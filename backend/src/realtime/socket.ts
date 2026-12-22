import type { Server as HttpServer } from "http";
import { Server as SocketIOServer } from "socket.io";
import { getAllowedCorsOrigins } from "../config/env";
import { verifyAuthToken } from "../middlewares/auth.middleware";
import { isManagerRole, normalizeRole } from "../utils/validators";
import type { TelemetryAlertItem } from "../models/types";

let ioInstance: SocketIOServer | null = null;

export const TELEMETRY_ROOM = "telemetry:managers";

export function attachSocketServer(httpServer: HttpServer): SocketIOServer {
  const origins = getAllowedCorsOrigins();
  ioInstance = new SocketIOServer(httpServer, {
    cors: {
      origin: origins.length > 0 ? origins : false,
      methods: ["GET", "POST"],
      credentials: true,
    },
  });

  // Handshake exige JWT válido (auth: { token } ou Authorization: Bearer).
  ioInstance.use((socket, next) => {
    const fromAuth =
      typeof socket.handshake.auth?.token === "string"
        ? socket.handshake.auth.token
        : "";
    const header = socket.handshake.headers.authorization;
    const fromHeader = header?.startsWith("Bearer ") ? header.slice(7).trim() : "";
    const token = fromAuth || fromHeader;
    if (!token) {
      return next(new Error("Unauthorized"));
    }
    try {
      const payload = verifyAuthToken(token);
      socket.data.user = payload;
      return next();
    } catch {
      return next(new Error("Unauthorized"));
    }
  });

  ioInstance.on("connection", (socket) => {
    const role = normalizeRole(String(socket.data.user?.role ?? ""));
    socket.join(`role:${role}`);
    if (isManagerRole(role)) {
      socket.join(TELEMETRY_ROOM);
    }
    socket.on("disconnect", () => {
      // sem log de dados do usuário
    });
  });

  return ioInstance;
}

export function emitTelemetryAlert(alert: TelemetryAlertItem): void {
  if (!ioInstance) return;
  // Telemetria só para administrador/gestor autenticados, nunca broadcast aberto.
  ioInstance.to(TELEMETRY_ROOM).emit("telemetry_alert", alert);
}
