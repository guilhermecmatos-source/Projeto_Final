import type { Server as HttpServer } from "http";
import { Server as SocketIOServer } from "socket.io";
import { getAllowedCorsOrigins } from "../config/env";
import type { TelemetryAlertItem } from "../models/types";

let ioInstance: SocketIOServer | null = null;

export function attachSocketServer(httpServer: HttpServer): SocketIOServer {
  const origins = getAllowedCorsOrigins();
  ioInstance = new SocketIOServer(httpServer, {
    cors: {
      origin: origins.length > 0 ? origins : false,
      methods: ["GET", "POST"],
    },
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
