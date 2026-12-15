import fs from "fs";
import path from "path";
import { Request, Response } from "express";
import { query } from "../database/connection";
import {
  getUploadPublicPath,
  removeUploadedFile,
  resolveUploadFilePath,
} from "../middlewares/upload.middleware";
import { normalizeRole, FleetUserRole } from "../utils/validators";
import { sendError } from "../utils/errors";

type UploadEntityType =
  | "driver_cnh"
  | "driver_profile"
  | "vehicle"
  | "fuel_receipt"
  | "partner"
  | "maintenance_defect"
  | "generic";

/** Matriz de permissão por tipo de entidade. */
export const UPLOAD_PERMISSIONS: Record<UploadEntityType, FleetUserRole[]> = {
  driver_cnh: ["gestor", "administrador", "motorista"],
  driver_profile: ["gestor", "administrador", "motorista"],
  vehicle: ["gestor", "administrador"],
  fuel_receipt: ["gestor", "administrador", "motorista", "solicitante"],
  partner: ["gestor", "administrador"],
  maintenance_defect: ["gestor", "administrador", "motorista"],
  generic: ["gestor", "administrador", "motorista", "solicitante"],
};

/** Tabela onde o entityId deve existir antes de aceitar o upload. */
const ENTITY_TABLES: Partial<Record<UploadEntityType, string>> = {
  driver_cnh: "drivers",
  driver_profile: "drivers",
  vehicle: "vehicles",
  fuel_receipt: "fuel_records",
  partner: "partners",
  maintenance_defect: "maintenances",
};

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const DOWNLOAD_MIME: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".pdf": "application/pdf",
};

function discardTempFile(req: Request): void {
  const filename = req.file?.filename;
  if (filename) removeUploadedFile(filename);
}

export class UploadController {
  async uploadFile(req: Request, res: Response) {
    try {
      if (!req.file) return sendError(res, 400, "Nenhum arquivo enviado");
      if (!req.user) {
        discardTempFile(req);
        return sendError(res, 401, "Unauthorized");
      }

      const rawType = String(req.body.entityType || "generic").trim();
      if (!(rawType in UPLOAD_PERMISSIONS)) {
        discardTempFile(req);
        return sendError(res, 400, "Tipo de entidade inválido para upload.");
      }
      const entityType = rawType as UploadEntityType;

      const role = normalizeRole(req.user.role);
      if (!UPLOAD_PERMISSIONS[entityType].includes(role)) {
        discardTempFile(req);
        return sendError(res, 403, "Permissão insuficiente para este tipo de upload.");
      }

      const entityId = req.body.entityId ? String(req.body.entityId).trim() : null;
      if (entityType !== "generic" && !entityId) {
        discardTempFile(req);
        return sendError(res, 400, "entityId é obrigatório para este tipo de upload.");
      }

      if (entityId) {
        if (!UUID_RE.test(entityId)) {
          discardTempFile(req);
          return sendError(res, 400, "entityId inválido.");
        }
        const table = ENTITY_TABLES[entityType];
        if (table) {
          const found = await query<{ id: string }>(
            `SELECT id FROM \`${table}\` WHERE id = ? LIMIT 1`,
            [entityId]
          );
          if (found.length === 0) {
            discardTempFile(req);
            return sendError(res, 404, "Entidade vinculada não encontrada.");
          }
        }
      }

      const publicPath = getUploadPublicPath(req.file.filename);

      await query(
        `INSERT INTO uploads (entity_type, entity_id, filename, mime_type, path, size_bytes)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [entityType, entityId, req.file.originalname, req.file.mimetype, publicPath, req.file.size]
      );

      if (entityId) {
        if (entityType === "driver_cnh") {
          if (req.file.mimetype === "application/pdf") {
            await query(
              `UPDATE drivers SET cnh_pdf_url = $2, updated_at = NOW() WHERE id = $1`,
              [entityId, publicPath]
            );
          } else {
            await query(
              `UPDATE drivers SET cnh_image_url = $2, updated_at = NOW() WHERE id = $1`,
              [entityId, publicPath]
            );
          }
        } else if (entityType === "driver_profile") {
          await query(
            `UPDATE drivers SET profile_image_url = $2, updated_at = NOW() WHERE id = $1`,
            [entityId, publicPath]
          );
        } else if (entityType === "vehicle") {
          await query(`UPDATE vehicles SET photo_url = $2, updated_at = NOW() WHERE id = $1`, [
            entityId,
            publicPath,
          ]);
        } else if (entityType === "fuel_receipt") {
          await query(`UPDATE fuel_records SET receipt_url = $2 WHERE id = $1`, [
            entityId,
            publicPath,
          ]);
        } else if (entityType === "partner") {
          await query(`UPDATE partners SET logo_url = $2, updated_at = NOW() WHERE id = $1`, [
            entityId,
            publicPath,
          ]);
        } else if (entityType === "maintenance_defect") {
          await query(`UPDATE maintenances SET photo_url = $2 WHERE id = $1`, [
            entityId,
            publicPath,
          ]);
        }
      }

      return res.status(201).json({
        path: publicPath,
        filename: req.file.originalname,
        mimeType: req.file.mimetype,
        size: req.file.size,
      });
    } catch (err) {
      console.error("[upload]", err);
      discardTempFile(req);
      return sendError(res, 500, "Erro ao processar upload de arquivo");
    }
  }

  /** GET /uploads/:filename autenticado (Bearer ou cookie HttpOnly). */
  async serveFile(req: Request, res: Response) {
    const filename = String(req.params.filename || "");
    const filePath = resolveUploadFilePath(filename);
    if (!filePath) return sendError(res, 400, "Nome de arquivo inválido.");

    try {
      const stat = await fs.promises.stat(filePath);
      if (!stat.isFile()) return sendError(res, 404, "Arquivo não encontrado.");

      const mime = DOWNLOAD_MIME[path.extname(filename).toLowerCase()] ?? "application/octet-stream";
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader("Content-Type", mime);
      res.setHeader("Content-Length", stat.size);
      res.setHeader("Cache-Control", "private, max-age=300");
      res.setHeader("Content-Disposition", `inline; filename="${filename}"`);

      const stream = fs.createReadStream(filePath);
      stream.on("error", (err) => {
        console.error("[upload:serve]", err);
        if (!res.headersSent) res.status(500).end();
      });
      stream.pipe(res);
      return;
    } catch {
      return sendError(res, 404, "Arquivo não encontrado.");
    }
  }
}

export const uploadController = new UploadController();
