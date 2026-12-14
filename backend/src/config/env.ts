import crypto from "crypto";

const INSECURE_DEFAULT_SECRETS = new Set([
  "",
  "fallback-secret",
  "fleet-platform-jwt-secret-dev",
  "your-super-secret-jwt-key-change-in-production",
]);

let ephemeralDevSecret: string | null = null;

export function getJwtSecret(): string {
  const configured = process.env.JWT_SECRET?.trim() ?? "";
  const isProd = process.env.NODE_ENV === "production";

  if (configured && !INSECURE_DEFAULT_SECRETS.has(configured)) {
    if (isProd && configured.length < 16) {
      throw new Error("JWT_SECRET must have at least 16 characters in production.");
    }
    return configured;
  }

  if (isProd) {
    throw new Error(
      "JWT_SECRET environment variable must be set to a secure value in production."
    );
  }

  if (configured) {
    return configured;
  }

  if (!ephemeralDevSecret) {
    ephemeralDevSecret = crypto.randomBytes(32).toString("hex");
  }
  return ephemeralDevSecret;
}

export function getAllowedCorsOrigins(): string[] {
  const configured = process.env.CORS_ORIGIN?.trim();
  const list = configured
    ? configured
        .split(",")
        .map((origin) => origin.trim())
        .filter(Boolean)
    : [];

  if (process.env.NODE_ENV !== "production") {
    const devDefaults = [
      "http://localhost:3000",
      "http://127.0.0.1:3000",
      "http://frontend:3000",
    ];
    for (const origin of devDefaults) {
      if (!list.includes(origin)) list.push(origin);
    }
  }

  return list;
}
