import { NextRequest, NextResponse } from "next/server";

const isDev = process.env.NODE_ENV !== "production";

function originOf(value: string | undefined): string | null {
  if (!value) return null;
  try {
    return new URL(value).origin;
  } catch {
    return null;
  }
}

function generateNonce(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

/** Origens https do backend no Render (API e Socket.IO). */
function backendOrigins(): string[] {
  const origins = [
    originOf(process.env.NEXT_PUBLIC_API_URL),
    originOf(process.env.NEXT_PUBLIC_SOCKET_URL),
  ].filter((origin): origin is string => Boolean(origin));
  return [...new Set(origins)];
}

function buildConnectSrc(): string {
  const sources = ["'self'"];

  for (const origin of backendOrigins()) {
    sources.push(origin, origin.replace(/^http/, "ws"));
  }

  if (isDev) {
    sources.push("ws:", "wss:", "http://127.0.0.1:3001", "http://localhost:3001");
  }

  return sources.join(" ");
}

function buildImgSrc(): string {
  const sources = [
    "'self'",
    "data:",
    "blob:",
    "https://images.unsplash.com",
    "https://lh3.googleusercontent.com",
    "https://quickchart.io",
    "https://api.qrserver.com",
    "https://*.tile.openstreetmap.org",
    "https://server.arcgisonline.com",
  ];

  // /uploads/:filename é servido pelo backend; em produção ele fica em outra origem.
  for (const origin of backendOrigins()) sources.push(origin);

  return [...new Set(sources)].join(" ");
}

function buildCsp(nonce: string): string {
  const directives = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${isDev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://unpkg.com https://cdn.jsdelivr.net",
    "font-src 'self' data: https://fonts.gstatic.com",
    `img-src ${buildImgSrc()}`,
    `connect-src ${buildConnectSrc()}`,
    "worker-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ];

  const reportUri = process.env.CSP_REPORT_URI;
  if (reportUri) directives.push(`report-uri ${reportUri}`);

  return directives.join("; ");
}

export function middleware(request: NextRequest) {
  const nonce = generateNonce();
  const csp = buildCsp(nonce);

  // O cabeçalho na requisição é interno: o Next lê o nonce e o aplica nos
  // scripts que injeta. Resposta em Report-Only para observar violações.
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("Content-Security-Policy", csp);
  requestHeaders.set("x-nonce", nonce);

  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set("Content-Security-Policy-Report-Only", csp);
  response.headers.set("x-nonce", nonce);

  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
