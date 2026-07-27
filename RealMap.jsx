import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { xyToLatLng } from "./useGeoLocation.js";

// Rabat medina center — used as default when no GPS
const RABAT_CENTER = [34.0252, -6.8340];

// Custom tooltip style injected once
function injectMapStyles() {
  if (document.getElementById("rifqa-map-styles")) return;
  const s = document.createElement("style");
  s.id = "rifqa-map-styles";
  s.textContent = `
    .rifqa-tooltip {
      background: #1C1410 !important;
      border: 1px solid #4A3B2D !important;
      color: #EDE1CC !important;
      font-family: 'Inter', sans-serif !important;
      font-size: 11px !important;
      font-weight: 600 !important;
      padding: 3px 8px !important;
      border-radius: 6px !important;
      box-shadow: 0 2px 8px rgba(0,0,0,0.5) !important;
      white-space: nowrap !important;
    }
    .rifqa-tooltip::before { display: none !important; }
    .leaflet-container { background: #271C16 !important; }
    .leaflet-tile-pane { filter: saturate(0.7) brightness(0.85) sepia(0.15); }
    .leaflet-control-attribution { background: #1C1410bb !important; color: #6B5D4F !important; font-size: 9px !important; }
    .leaflet-control-zoom a { background: #271C16 !important; color: #EDE1CC !important; border-color: #4A3B2D !important; }
    .rifqa-you-pulse {
      border-radius: 50%;
      background: rgba(239,194,107,0.25);
      animation: rifqa-pulse 2s ease-out infinite;
    }
    @keyframes rifqa-pulse {
      0%   { transform: scale(0.5); opacity: 1; }
      100% { transform: scale(2.5); opacity: 0; }
    }
  `;
  document.head.appendChild(s);
}

export default function RealMap({ members, suggestion }) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const markersRef = useRef({});
  const suggMarkerRef = useRef(null);
  const pulseLayerRef = useRef(null);
  const hasFittedBounds = useRef(false);

  // ── Init map ──────────────────────────────────────────────────────────────
  useEffect(() => {
    injectMapStyles();
    if (mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: RABAT_CENTER,
      zoom: 15,
      zoomControl: true,
      attributionControl: true,
    });

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "© OpenStreetMap contributors",
      maxZoom: 19,
    }).addTo(map);

    mapRef.current = map;
    return () => {
      map.remove();
      mapRef.current = null;
      markersRef.current = {};
    };
  }, []);

  // ── Update member markers ─────────────────────────────────────────────────
  useEffect(() => {
    const map = mapRef.current;
    if (!map || members.length === 0) return;

    const currentIds = new Set(members.map((m) => m.id));

    // Remove stale markers
    Object.keys(markersRef.current).forEach((id) => {
      if (!currentIds.has(id)) {
        markersRef.current[id].remove();
        delete markersRef.current[id];
      }
    });

    // Find "You" real position to anchor bots nearby
    const youMember = members.find((m) => m.isYou);
    const youHasGps = youMember && youMember.lat != null && youMember.lng != null;
    const youLat = youHasGps ? youMember.lat : RABAT_CENTER[0];
    const youLng = youHasGps ? youMember.lng : RABAT_CENTER[1];

    const latLngs = [];

    members.forEach((m) => {
      let lat, lng;

      if (!m.isBot && m.lat != null && m.lng != null) {
        // Real GPS for You AND your real friends
        lat = m.lat; lng = m.lng;
      } else {
        // Place bots in a ~300m radius around "You" based on their x/y offsets
        // x/y in 0-100 grid → offset in degrees (~0.003° per unit ≈ 300m spread)
        const offsetLat = ((50 - (m.y ?? 50)) / 100) * 0.008;
        const offsetLng = (((m.x ?? 50) - 50) / 100) * 0.010;
        lat = youLat + offsetLat;
        lng = youLng + offsetLng;
      }

      latLngs.push([lat, lng]);

      if (markersRef.current[m.id]) {
        markersRef.current[m.id].setLatLng([lat, lng]);
      } else {
        const marker = L.circleMarker([lat, lng], {
          radius: m.isYou ? 11 : 8,
          fillColor: m.color,
          color: "#1C1410",
          weight: m.isYou ? 3 : 2,
          fillOpacity: 0.92,
        })
          .bindTooltip(m.name, {
            permanent: true,
            direction: "top",
            offset: [0, m.isYou ? -14 : -11],
            className: "rifqa-tooltip",
          })
          .addTo(map);
        markersRef.current[m.id] = marker;
      }

      // Animated pulse ring for "You" with live GPS
      if (m.isYou && m.gpsLive && m.lat != null) {
        if (pulseLayerRef.current) pulseLayerRef.current.remove();
        pulseLayerRef.current = L.marker([lat, lng], {
          icon: L.divIcon({
            className: "",
            html: `<div class="rifqa-you-pulse" style="width:40px;height:40px;margin:-20px 0 0 -20px;"></div>`,
            iconSize: [0, 0],
          }),
          interactive: false,
          zIndexOffset: -100,
        }).addTo(map);
      }
    });

    // Fit map to show ALL members ONLY ONCE (so user can pan/zoom freely)
    if (!hasFittedBounds.current && latLngs.length > 0) {
      if (latLngs.length > 1) {
        map.fitBounds(L.latLngBounds(latLngs).pad(0.25), { animate: true, maxZoom: 16 });
      } else {
        map.setView(latLngs[0], 15, { animate: true });
      }
      hasFittedBounds.current = true;
    }
  }, [members]);

  // ── Suggestion landmark marker ────────────────────────────────────────────
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (suggMarkerRef.current) {
      suggMarkerRef.current.remove();
      suggMarkerRef.current = null;
    }

    if (!suggestion) return;

    const ll = xyToLatLng(suggestion.x, suggestion.y);
    suggMarkerRef.current = L.marker([ll.lat, ll.lng], {
      icon: L.divIcon({
        className: "",
        html: `<div style="
          width: 32px; height: 32px; margin: -16px 0 0 -16px;
          background: #D9A441; border: 3px solid #EFC26B;
          border-radius: 50% 50% 50% 0; transform: rotate(-45deg);
          box-shadow: 0 3px 12px rgba(217,164,65,0.6);
        "></div>`,
        iconSize: [0, 0],
      }),
    })
      .bindTooltip(`📍 ${suggestion.name}`, {
        permanent: true,
        direction: "top",
        offset: [0, -20],
        className: "rifqa-tooltip",
      })
      .addTo(map);

    map.panTo([ll.lat, ll.lng], { animate: true });
  }, [suggestion]);

  return (
    <div
      ref={containerRef}
      style={{ width: "100%", height: 340, borderRadius: 8, overflow: "hidden" }}
    />
  );
}
