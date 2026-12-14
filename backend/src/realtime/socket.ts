import type { Server as HttpServer } from "http";
import { Server as SocketIOServer } from "socket.io";
import jwt from "jsonwebtoken";
import { getAllowedCorsOrigins, getJwtSecret } from "../config/env";
import type { TelemetryAlertItem } from "../models/types";

let ioInstance: SocketIOServer | null = null;

export function extractHandshakeToken(socket: {
  handshake: { auth?: { token?: unknown }; headers: { authorization?: string } };
}): string | null {
  const authToken = socket.handshake.auth?.token;
  if (typeof authToken === "string" && authToken.trim()) {
    return authToken.trim();
  }
  const header = socket.handshake.headers.authorization;
  if (header?.startsWith("Bearer ")) {
    const headerToken = header.slice(7).trim();
    return headerToken || null;
  }
  return null;
}

export function attachSocketServer(httpServer: HttpServer): SocketIOServer {
  const origins = getAllowedCorsOrigins();
  ioInstance = new SocketIOServer(httpServer, {
    cors: {
      origin: origins.length > 0 ? origins : false,
      methods: ["GET", "POST"],
    },
  });

  // O handshake exige JWT válido. Conexões sem token são recusadas.
  ioInstance.use((socket, next) => {
    const token = extractHandshakeToken(socket);
    if (!token) {
      return next(new Error("unauthorized"));
    }
    try {
      jwt.verify(token, getJwtSecret());
      return next();
    } catch {
      return next(new Error("unauthorized"));
    }
  });

  ioInstance.on("connection", (socket) => {
    console.log(`[ws] Cliente conectado: ${socket.id}`);
    socket.on("disconnect", () => {
      console.log(`[ws] Cliente desconectado: ${socket.id}`);
    });
  });

  return ioInstance;
}

export function emitTelemetryAlert(alert: TelemetryAlertItem): void {
  if (!ioInstance) return;
  ioInstance.emit("telemetry_alert", alert);
}
