import express, { NextFunction, Request, Response } from "express";
import cors from "cors";
import helmet from "helmet";
import multer from "multer";
import swaggerUi from "swagger-ui-express";
import { swaggerSpec } from "./config/swagger";
import { getAllowedCorsOrigins } from "./config/env";
import { pingDatabase } from "./database/connection";
import { authenticate } from "./middlewares/auth.middleware";
import { uploadController } from "./controllers/upload.controller";

import authRoutes from "./routes/auth.routes";
import vehicleRoutes from "./routes/vehicle.routes";
import driverRoutes from "./routes/driver.routes";
import travelRoutes from "./routes/travel.routes";
import fuelRoutes from "./routes/fuel.routes";
import maintenanceRoutes from "./routes/maintenance.routes";
import dashboardRoutes from "./routes/dashboard.routes";
import geocodingRoutes from "./routes/geocoding.routes";
import uploadRoutes from "./routes/upload.routes";
import userRoutes from "./routes/user.routes";
import ruvRoutes from "./routes/ruv.routes";
import intelligenceRoutes from "./routes/intelligence.routes";
import partnerRoutes from "./routes/partner.routes";
import reportsRoutes from "./routes/reports.routes";
import contractRoutes from "./routes/contract.routes";
import chatRoutes from "./routes/chat.routes";
import marketplaceRoutes from "./routes/marketplace.routes";
import telemetryRoutes from "./routes/telemetry.routes";
import aiChatRoutes from "./routes/ai-chat.routes";

export function createApp() {
  const app = express();
  const allowedOrigins = getAllowedCorsOrigins();

  app.disable("x-powered-by");
  // Render/Netlify/qualquer proxy: confia no X-Forwarded-* para IP e protocolo.
  if (process.env.TRUST_PROXY) {
    const value = process.env.TRUST_PROXY;
    app.set("trust proxy", /^\d+$/.test(value) ? Number(value) : value === "true" ? 1 : value);
  } else if (process.env.NODE_ENV === "production") {
    app.set("trust proxy", 1);
  }
  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: "cross-origin" },
      contentSecurityPolicy: false,
    })
  );

  app.use(
    cors({
      origin(origin, callback) {
        // Allow server-to-server / curl / Next.js proxy requests without Origin header
        if (!origin) return callback(null, true);
        // Em produção sem CORS_ORIGIN definido, nenhuma origem cross-site é aceita.
        if (allowedOrigins.includes(origin)) {
          return callback(null, true);
        }
        return callback(new Error("Origin not allowed by CORS"));
      },
      credentials: true,
    })
  );

  app.use(express.json({ limit: "2mb" }));
  // Uploads são servidos por rota autenticada (Bearer ou cookie HttpOnly).
  // Não há static aberto em /uploads.
  app.get("/uploads/:filename", authenticate, (req, res) =>
    uploadController.serveFile(req, res)
  );

  app.get("/health", async (_req, res) => {
    try {
      await pingDatabase();
      res.json({ status: "ok", service: "fleet-platform-api", database: "connected" });
    } catch {
      res.status(503).json({ status: "degraded", service: "fleet-platform-api", database: "disconnected" });
    }
  });

  app.use("/api-docs", swaggerUi.serve, swaggerUi.setup(swaggerSpec));
  app.get("/api-docs.json", (_req, res) => {
    res.json(swaggerSpec);
  });

  app.use("/api/auth", authRoutes);
  app.use("/api/users", userRoutes);
  app.use("/api/vehicles", vehicleRoutes);
  app.use("/api/drivers", driverRoutes);
  app.use("/api/travels", travelRoutes);
  app.use("/api/fuel", fuelRoutes);
  app.use("/api/maintenance", maintenanceRoutes);
  app.use("/api/dashboard", dashboardRoutes);
  app.use("/api/geocoding", geocodingRoutes);
  app.use("/api/uploads", uploadRoutes);
  app.use("/api/ruv", ruvRoutes);
  app.use("/api/intelligence", intelligenceRoutes);
  app.use("/api/partners", partnerRoutes);
  app.use("/api/reports", reportsRoutes);
  app.use("/api/contracts", contractRoutes);
  app.use("/api/chat", chatRoutes);
  app.use("/api/marketplace", marketplaceRoutes);
  app.use("/api/telemetry", telemetryRoutes);
  app.use("/api/ai-chat", aiChatRoutes);

  app.use((_req, res) => {
    res.status(404).json({ error: "Route not found" });
  });

  // Centralized error handler (Multer, JSON parse, CORS, unexpected errors)
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof multer.MulterError) {
      if (err.code === "LIMIT_FILE_SIZE") {
        return res.status(413).json({ error: "Arquivo excede o limite máximo de 10 MB." });
      }
      return res.status(400).json({ error: err.message });
    }
    if (err instanceof SyntaxError && "body" in err) {
      return res.status(400).json({ error: "JSON inválido no corpo da requisição." });
    }
    if (err instanceof Error && err.message === "Origin not allowed by CORS") {
      return res.status(403).json({ error: "Origem não autorizada pelo CORS." });
    }
    if (err instanceof Error && err.message.includes("Tipo de arquivo não permitido")) {
      return res.status(400).json({ error: err.message });
    }
    console.error("[api:error]", err);
    return res.status(500).json({ error: "Erro interno no servidor." });
  });

  return app;
}
