import express, { NextFunction, Request, Response } from "express";
import cors from "cors";
import helmet from "helmet";
import multer from "multer";
import fs from "fs";
import path from "path";
import rateLimit from "express-rate-limit";
import swaggerUi from "swagger-ui-express";
import { swaggerSpec } from "./config/swagger";
import { getAllowedCorsOrigins } from "./config/env";
import { pingDatabase } from "./database/connection";
import { authenticate, authorize } from "./middlewares/auth.middleware";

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

const UPLOAD_DIR = path.resolve(process.cwd(), "uploads");
const UPLOAD_EXT = new Set([".jpg", ".jpeg", ".png", ".webp", ".pdf"]);

export function createApp() {
  const app = express();
  const allowedOrigins = getAllowedCorsOrigins();
  const isProd = process.env.NODE_ENV === "production";

  app.disable("x-powered-by");
  if (process.env.TRUST_PROXY === "true") {
    app.set("trust proxy", 1);
  }
  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: "same-site" },
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'", "'unsafe-inline'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          imgSrc: ["'self'", "data:", "blob:"],
          connectSrc: ["'self'"],
          fontSrc: ["'self'", "data:"],
          objectSrc: ["'none'"],
          frameAncestors: ["'none'"],
          baseUri: ["'self'"],
          formAction: ["'self'"],
        },
      },
    })
  );

  // CORS restrito: só origens de CORS_ORIGIN (em dev, localhost:3000).
  // Lista vazia NÃO libera tudo; requisição sem Origin (curl/proxy interno)
  // continua permitida porque não é uma origem de navegador.
  app.use(
    cors({
      origin(origin, callback) {
        if (!origin) return callback(null, true);
        if (allowedOrigins.includes(origin)) {
          return callback(null, true);
        }
        return callback(new Error("Origin not allowed by CORS"));
      },
      credentials: true,
    })
  );

  const generalLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: process.env.NODE_ENV === "test" ? 10000 : 600,
    standardHeaders: true,
    legacyHeaders: false,
    skip: (req) => req.path === "/health",
    message: { error: "Muitas requisições. Tente novamente em alguns minutos." },
  });
  app.use(generalLimiter);

  app.use(express.json({ limit: "2mb" }));

  app.get("/health", async (_req, res) => {
    try {
      await pingDatabase();
      res.json({ status: "ok", service: "fleet-platform-api", database: "connected" });
    } catch {
      res.status(503).json({ status: "degraded", service: "fleet-platform-api", database: "disconnected" });
    }
  });

  // Arquivos enviados (CNH, foto, recibo) nunca são públicos:
  // exige JWT válido e bloqueia path traversal.
  app.get("/uploads/:filename", authenticate, (req, res) => {
    const filename = path.basename(String(req.params.filename || ""));
    if (!filename || filename !== req.params.filename) {
      return res.status(400).json({ error: "Nome de arquivo inválido." });
    }
    if (!UPLOAD_EXT.has(path.extname(filename).toLowerCase())) {
      return res.status(404).json({ error: "Arquivo não encontrado." });
    }
    const filePath = path.resolve(UPLOAD_DIR, filename);
    if (!filePath.startsWith(UPLOAD_DIR + path.sep)) {
      return res.status(400).json({ error: "Nome de arquivo inválido." });
    }
    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ error: "Arquivo não encontrado." });
    }
    res.setHeader("Cache-Control", "private, no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    return res.sendFile(filePath);
  });

  // Swagger: aberto só fora de produção; em produção, só com
  // SWAGGER_ENABLED=true e login de administrador/gestor.
  const swaggerGuard: express.RequestHandler[] =
    isProd && process.env.SWAGGER_ENABLED !== "true"
      ? [
          (_req, res) => {
            res.status(404).json({ error: "Route not found" });
          },
        ]
      : isProd
        ? [authenticate, authorize("administrador", "gestor")]
        : [];
  app.use("/api-docs", ...swaggerGuard, swaggerUi.serve, swaggerUi.setup(swaggerSpec));
  app.get("/api-docs.json", ...swaggerGuard, (_req, res) => {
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
