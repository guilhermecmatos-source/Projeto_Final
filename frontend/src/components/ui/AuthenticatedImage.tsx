"use client";

import { useEffect, useState } from "react";
import { getStoredAuth } from "@/lib/auth-storage";

interface AuthenticatedImageProps extends React.ImgHTMLAttributes<HTMLImageElement> {
  src: string;
}

/**
 * Imagem que pode estar em /uploads/... (agora exige Authorization no servidor).
 * Para uploads: busca via fetch com o token e usa objectURL.
 * Para o resto (imagem pública, dataURL, blob): renderiza direto.
 */
export default function AuthenticatedImage({ src, alt = "", ...props }: AuthenticatedImageProps) {
  const needsAuth = src.includes("/uploads/");
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!needsAuth) return;
    let cancelled = false;
    let createdUrl: string | null = null;
    const { token } = getStoredAuth();
    // Normaliza para caminho relativo (rewrite do Next leva ao backend)
    const path = src.startsWith("http") ? new URL(src).pathname : src;
    fetch(path, {
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.blob();
      })
      .then((blob) => {
        if (cancelled) return;
        createdUrl = URL.createObjectURL(blob);
        setObjectUrl(createdUrl);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [src, needsAuth]);

  if (!needsAuth) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt={alt} {...props} />;
  }
  if (failed || !objectUrl) {
    return (
      <span
        role="img"
        aria-label={alt || "Imagem indisponível"}
        className={props.className}
        style={{ display: "flex", alignItems: "center", justifyContent: "center", ...props.style }}
      >
        {failed ? "Imagem indisponível" : ""}
      </span>
    );
  }
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={objectUrl} alt={alt} {...props} />;
}
