import { useEffect, useRef } from "react";
import { io, Socket } from "socket.io-client";
import type { TelemetryAlert } from "@/types";
import { getSocketUrl } from "@/lib/socket-url";
import { getStoredAuth } from "@/lib/auth-storage";

export function useTelemetrySocket(
  isAuthenticated: boolean,
  onAlert: (alert: TelemetryAlert) => void
) {
  const socketRef = useRef<Socket | null>(null);

  useEffect(() => {
    if (!isAuthenticated) {
      if (socketRef.current) {
        socketRef.current.disconnect();
        socketRef.current = null;
      }
      return;
    }

    const socketUrl = getSocketUrl();
    if (!socketUrl) return;

    // O handshake do Socket.IO exige JWT válido.
    const { token } = getStoredAuth();
    if (!token) return;

    const socket = io(socketUrl, {
      transports: ["websocket", "polling"],
      autoConnect: true,
      auth: { token },
      reconnection: true,
      reconnectionAttempts: 10,
      reconnectionDelay: 2000,
    });

    const handleIncomingAlert = (alert: TelemetryAlert) => {
      onAlert(alert);
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("ws-telemetry-alert", { detail: alert }));
      }
    };

    socket.on("telemetry_alert", handleIncomingAlert);
    socket.on("telemetry-alert", handleIncomingAlert);

    socket.on("connect_error", (error) => {
      if (process.env.NODE_ENV === "development") {
        console.warn("[socket] Erro na conexão do WebSocket:", error.message);
      }
    });

    socketRef.current = socket;

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [isAuthenticated, onAlert]);

  return socketRef.current;
}
