/** @type {import('next').NextConfig} */
function getBackendUrl() {
  const defaultBackend =
    process.env.NODE_ENV === "production" ? "" : "http://127.0.0.1:3001";

  return (
    process.env.BACKEND_URL ||
    process.env.INTERNAL_API_URL ||
    defaultBackend
  ).replace(/\/$/, "");
}

const backendUrl = getBackendUrl();

const nextConfig = {
  reactStrictMode: true,
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "quickchart.io" },
      { protocol: "https", hostname: "api.qrserver.com" },
    ],
  },
  async rewrites() {
    const target = getBackendUrl();
    if (!target) return [];
    return [
      { source: "/api/:path*", destination: `${target}/api/:path*` },
      { source: "/uploads/:path*", destination: `${target}/uploads/:path*` },
    ];
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=(self)",
          },
          { key: "Strict-Transport-Security", value: "max-age=31536000" },
        ],
      },
    ];
  },
  logging: {
    fetches: { fullUrl: process.env.NODE_ENV === "development" },
  },
};

if (process.env.NODE_ENV === "development" && backendUrl) {
  console.log(`[next] Proxy API → ${backendUrl}`);
}

module.exports = nextConfig;
