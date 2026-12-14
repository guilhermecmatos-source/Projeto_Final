import crypto from "crypto";
import multer from "multer";
import path from "path";
import fs from "fs";

const UPLOAD_DIR = path.join(process.cwd(), "uploads");

if (!fs.existsSync(UPLOAD_DIR)) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

const ALLOWED_MIME = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/jpg",
  "application/pdf",
]);

const ALLOWED_EXT = new Set([".jpg", ".jpeg", ".png", ".webp", ".pdf"]);

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOAD_DIR),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const safeExt = ALLOWED_EXT.has(ext) ? ext : "";
    cb(null, `${Date.now()}-${crypto.randomUUID()}${safeExt}`);
  },
});

export const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (ALLOWED_MIME.has(file.mimetype) && ALLOWED_EXT.has(ext)) {
      cb(null, true);
    } else {
      cb(new Error("Tipo de arquivo não permitido. Use JPG, PNG, WebP ou PDF."));
    }
  },
});

export function getUploadPublicPath(filename: string): string {
  return `/uploads/${filename}`;
}

export function getUploadDir(): string {
  return UPLOAD_DIR;
}

/**
 * Confina o nome de arquivo ao diretório de uploads.
 * Retorna null para nomes com separadores, `..` ou qualquer path fora da pasta.
 */
export function resolveUploadFilePath(filename: string): string | null {
  if (!filename || filename.includes("\0")) return null;
  if (filename !== path.basename(filename)) return null;
  const base = path.resolve(UPLOAD_DIR);
  const resolved = path.resolve(base, filename);
  if (resolved !== path.join(base, filename)) return null;
  if (!resolved.startsWith(base + path.sep)) return null;
  return resolved;
}

export function removeUploadedFile(filename: string): void {
  const filePath = resolveUploadFilePath(filename);
  if (!filePath) return;
  try {
    fs.unlinkSync(filePath);
  } catch {
    // Arquivo já removido ou inacessível: nada a fazer.
  }
}
