"use client";

import { useEffect, useRef, useState } from "react";
import Icon from "@/components/ui/Icon";
import DemoBadge from "@/components/ui/DemoBadge";
import { travelsApi } from "@/services/api";

// Mapa operacional honesto:
// - Viagens/motoristas/placas vêm da API real (/travels/positions).
// - As coordenadas ainda NÃO vêm de rastreador GPS: o servidor devolve
//   posições de referência. Por isso o selo "dados de demonstração" fica
//   sempre visível e nenhum marcador se mexe sozinho fingindo rastreio.

interface Position {
  id: string;
  plate: string;
  driver: string;
  origin: string;
  destination: string;
  status: string;
  lat: number;
  lng: number;
}

function isValidCoord(lat: unknown, lng: unknown): boolean {
  return (
    typeof lat === "number" && typeof lng === "number" &&
    !isNaN(lat) && !isNaN(lng) && isFinite(lat) && isFinite(lng)
  );
}

function initials(name: string): string {
  return name.trim().split(/\s+/).slice(0, 2).map((p) => p[0]).join("").toUpperCase() || "?";
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] as string)
  );
}

export default function SatelliteOperationalMap() {
  const mapRef = useRef<HTMLDivElement>(null);
  const mapInstance = useRef<any>(null);
  const markersRef = useRef<any[]>([]);
  const userMarkerRef = useRef<any>(null);
  const hasCentered = useRef(false);
  const [positions, setPositions] = useState<Position[]>([]);
  const [loadError, setLoadError] = useState(false);
  const [gps, setGps] = useState<{ lat: number; lng: number } | null>(null);
  const [gpsError, setGpsError] = useState("");
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    travelsApi
      .positions()
      .then((res) => {
        if (cancelled) return;
        const rows = Array.isArray(res.data) ? res.data : [];
        setPositions(rows.filter((r: Position) => isValidCoord(r.lat, r.lng)));
      })
      .catch(() => {
        if (!cancelled) setLoadError(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    let mapObserver: ResizeObserver;
    const capturedMapEl = mapRef.current;

    async function initMap() {
      const L = (await import("leaflet")).default;
      if (cancelled || !mapRef.current) return;

      const map = L.map(mapRef.current, {
        center: [-10.184, -48.355],
        zoom: 13,
        zoomControl: false,
        attributionControl: false,
      });

      L.tileLayer(
        "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
        { maxZoom: 19, attribution: "Tiles &copy; Esri" }
      ).addTo(map);
      L.tileLayer(
        "https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}",
        { maxZoom: 19, pane: "overlayPane" }
      ).addTo(map);
      L.control.zoom({ position: "topright" }).addTo(map);

      if (!document.getElementById("map-pulse-css")) {
        const style = document.createElement("style");
        style.id = "map-pulse-css";
        style.textContent = `
          .dark-popup .leaflet-popup-content-wrapper { background: transparent !important; box-shadow: none !important; padding: 0 !important; border-radius: 12px !important; }
          .dark-popup .leaflet-popup-content { margin: 0 !important; }
          .dark-popup .leaflet-popup-tip { background: #0c132b !important; border: 1px solid rgba(255,255,255,0.1) !important; }
          .dark-popup .leaflet-popup-close-button { color: #94a3b8 !important; top: 6px !important; right: 6px !important; font-size: 16px !important; }
        `;
        document.head.appendChild(style);
      }

      mapObserver = new ResizeObserver(() => {
        if (mapInstance.current) mapInstance.current.invalidateSize();
      });
      if (capturedMapEl) mapObserver.observe(capturedMapEl);

      mapInstance.current = map;
      setReady(true);
      requestAnimationFrame(() => map.invalidateSize());
      setTimeout(() => map.invalidateSize(), 400);
    }

    initMap();
    return () => {
      cancelled = true;
      if (mapObserver && capturedMapEl) mapObserver.unobserve(capturedMapEl);
      if (mapInstance.current) {
        mapInstance.current.remove();
        mapInstance.current = null;
      }
      markersRef.current = [];
    };
  }, []);

  // Marcadores das viagens reais (posição de demonstração, sem movimento falso)
  useEffect(() => {
    if (!ready || !mapInstance.current) return;
    let cancelled = false;
    import("leaflet").then(({ default: L }) => {
      if (cancelled || !mapInstance.current) return;
      markersRef.current.forEach((m) => m.remove());
      markersRef.current = positions.map((pos) => {
        const inProgress = pos.status === "in_progress";
        const color = inProgress ? "#22c55e" : "#f59e0b";
        const icon = L.divIcon({
          className: "",
          html: `<div style="background:${color};color:white;font-size:10px;font-weight:800;width:32px;height:32px;border-radius:50%;border:2.5px solid white;box-shadow:0 3px 12px rgba(0,0,0,0.5);display:flex;align-items:center;justify-content:center;">${escapeHtml(initials(pos.driver))}</div>`,
          iconSize: [32, 32],
          iconAnchor: [16, 16],
        });
        const popup = `
          <div style="font-family:'Inter',system-ui,sans-serif;min-width:220px;color:#e2e8f0;background:#0c132b;border-radius:12px;padding:12px 14px;border:1px solid rgba(255,255,255,0.1);">
            <p style="font-weight:800;font-size:11px;margin:0 0 2px;color:white;">${escapeHtml(pos.driver)}</p>
            <p style="font-size:9px;color:#94a3b8;margin:0 0 8px;">${escapeHtml(pos.plate)} • ${inProgress ? "Em andamento" : "Agendada"}</p>
            <p style="font-size:9px;color:#64748b;margin:0 0 2px;text-transform:uppercase;font-weight:700;">Origem</p>
            <p style="font-size:10px;margin:0 0 6px;color:#cbd5e1;">${escapeHtml(pos.origin)}</p>
            <p style="font-size:9px;color:#64748b;margin:0 0 2px;text-transform:uppercase;font-weight:700;">Destino</p>
            <p style="font-size:10px;margin:0 0 8px;color:#FCA311;font-weight:700;">${escapeHtml(pos.destination)}</p>
            <p style="font-size:8px;color:#fbbf24;margin:0;font-weight:700;">Posição de demonstração — sem rastreador GPS conectado.</p>
          </div>`;
        return L.marker([pos.lat, pos.lng], { icon })
          .addTo(mapInstance.current)
          .bindPopup(popup, { className: "dark-popup", closeButton: true, maxWidth: 260 });
      });
    });
    return () => {
      cancelled = true;
    };
  }, [ready, positions]);

  // GPS real do aparelho do usuário (esse sim é de verdade)
  useEffect(() => {
    if (!navigator.geolocation) {
      setGpsError("Geolocalização não suportada neste aparelho");
      return;
    }
    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        if (!isValidCoord(latitude, longitude)) return;
        setGps({ lat: latitude, lng: longitude });
        setGpsError("");
        if (mapInstance.current && !hasCentered.current) {
          hasCentered.current = true;
          import("leaflet").then(({ default: L }) => {
            if (!mapInstance.current) return;
            if (userMarkerRef.current) {
              userMarkerRef.current.setLatLng([latitude, longitude]);
            } else {
              userMarkerRef.current = L.marker([latitude, longitude], {
                icon: L.divIcon({
                  className: "",
                  html: `<div style="width:14px;height:14px;border-radius:50%;background:#3b82f6;border:3px solid white;box-shadow:0 2px 8px rgba(59,130,246,0.6);"></div>`,
                  iconSize: [14, 14],
                  iconAnchor: [7, 7],
                }),
              })
                .addTo(mapInstance.current)
                .bindPopup(
                  `<div style="font-family:sans-serif;color:#0c132b;padding:4px;"><p style="font-weight:800;font-size:11px;margin:0;">Sua localização</p><p style="font-size:9px;color:#666;margin:2px 0 0;">GPS do seu aparelho</p></div>`
                );
            }
          });
        }
      },
      () => setGpsError("GPS do aparelho indisponível"),
      { enableHighAccuracy: true, maximumAge: 10000 }
    );
    return () => navigator.geolocation.clearWatch(watchId);
  }, [ready]);

  return (
    <div className="relative">
      <div className="absolute top-3 left-3 z-[500] flex flex-col gap-1.5">
        <button
          onClick={() => mapInstance.current?.flyTo([-10.184, -48.355], 13, { duration: 1.2 })}
          title="Centralizar em Palmas"
          className="w-8 h-8 rounded-lg bg-black/70 backdrop-blur border border-white/10 flex items-center justify-center text-white hover:bg-black/90 transition shadow-lg"
        >
          <Icon name="my_location" className="text-sm" />
        </button>
        {gps && (
          <button
            onClick={() => mapInstance.current?.flyTo([gps.lat, gps.lng], 15, { duration: 1.2 })}
            title="Ir para sua localização"
            className="w-8 h-8 rounded-lg bg-blue-600/80 backdrop-blur border border-blue-400/30 flex items-center justify-center text-white hover:bg-blue-600 transition shadow-lg"
          >
            <Icon name="person_pin_circle" className="text-sm" />
          </button>
        )}
      </div>

      <div className="absolute left-3 bottom-4 z-[500] flex flex-col gap-1.5">
        <DemoBadge label="Posições de demonstração" />
        <div className="flex flex-col gap-0.5 rounded-lg bg-black/75 px-3 py-2 text-[9px] text-white backdrop-blur shadow-lg border border-white/5">
          <span className="text-slate-300">
            {loadError
              ? "Não foi possível carregar as viagens agora."
              : positions.length === 0
                ? "Nenhuma viagem em andamento ou agendada."
                : `${positions.length} viagem(ns) real(is) — posição no mapa é de demonstração, sem rastreador GPS.`}
          </span>
          {gps && (
            <span className="text-green-400 font-mono text-[8px]">
              Seu GPS: {gps.lat.toFixed(5)}, {gps.lng.toFixed(5)}
            </span>
          )}
          {gpsError && <span className="text-amber-400 text-[8px]">{gpsError}</span>}
        </div>
      </div>

      {positions.length > 0 && (
        <div className="absolute right-3 bottom-4 z-[500] rounded-lg bg-black/75 backdrop-blur px-3 py-2 shadow-lg border border-white/5 max-w-[180px]">
          <p className="text-[8px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">Viagens</p>
          <div className="space-y-1">
            {positions.slice(0, 5).map((pos) => (
              <div key={pos.id} className="flex items-center gap-2">
                <span
                  className="w-2.5 h-2.5 rounded-full border border-white/30 shrink-0"
                  style={{ background: pos.status === "in_progress" ? "#22c55e" : "#f59e0b" }}
                />
                <span className="text-[9px] text-slate-300 font-bold truncate">{pos.plate}</span>
                <span className="text-[8px] text-slate-500 truncate">{pos.driver}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      <div ref={mapRef} className="w-full overflow-hidden h-[340px]" />
    </div>
  );
}
