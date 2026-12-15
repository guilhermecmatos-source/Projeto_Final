/**
 * Caminhos salvos no banco vêm como `/uploads/<arquivo>` (servidos pelo backend).
 * Quando o backend está em outra origem (Render), o navegador precisa da URL absoluta.
 */
function backendOrigin(): string {
  const api = process.env.NEXT_PUBLIC_API_URL;
  if (api?.startsWith("http")) {
    try {
      return new URL(api).origin;
    } catch {
      /* URL inválida: cai no fallback abaixo */
    }
  }
  const backend = process.env.BACKEND_URL || process.env.INTERNAL_API_URL;
  if (backend?.startsWith("http")) return backend.replace(/\/$/, "");
  return "";
}

export function assetUrl(path?: string | null): string {
  if (!path) return "";
  if (/^(https?:|data:|blob:)/i.test(path)) return path;
  if (!path.startsWith("/")) return path;
  return `${backendOrigin()}${path}`;
}
