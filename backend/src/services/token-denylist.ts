import crypto from "crypto";

/**
 * Denylist em memória de tokens revogados no logout.
 * Limitação conhecida: reiniciar o processo limpa a lista; tokens têm
 * validade máxima de 8h. Para múltiplas instâncias, migrar para DB/Redis.
 */
const revoked = new Map<string, number>(); // chave -> exp (epoch ms)

function keyFor(token: string, jti?: string): string {
  if (jti) return `jti:${jti}`;
  return `sha256:${crypto.createHash("sha256").update(token).digest("hex")}`;
}

function prune(now = Date.now()): void {
  for (const [k, exp] of revoked) {
    if (exp <= now) revoked.delete(k);
  }
}

export function revokeToken(token: string, jti?: string, expSeconds?: number): void {
  prune();
  const expMs = expSeconds ? expSeconds * 1000 : Date.now() + 8 * 60 * 60 * 1000;
  revoked.set(keyFor(token, jti), expMs);
  // Também guarda pelo hash, para tokens antigos sem jti.
  revoked.set(keyFor(token), expMs);
}

export function isTokenRevoked(token: string, jti?: string): boolean {
  prune();
  return revoked.has(keyFor(token, jti)) || revoked.has(keyFor(token));
}
