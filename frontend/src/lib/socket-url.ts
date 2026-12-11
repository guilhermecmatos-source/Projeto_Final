export function resolveSocketUrl(
  configuredUrl: string | undefined,
  nodeEnv: string,
  browserOrigin: string | undefined
): string | null {
  if (configuredUrl) return configuredUrl;
  if (nodeEnv === "production" || !browserOrigin) return null;

  const localUrl = new URL(browserOrigin);
  localUrl.port = "3001";
  return localUrl.origin;
}

export function getSocketUrl(): string | null {
  return resolveSocketUrl(
    process.env.NEXT_PUBLIC_SOCKET_URL,
    process.env.NODE_ENV,
    typeof window === "undefined" ? undefined : window.location.origin
  );
}
