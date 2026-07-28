import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { xyToLatLng } from "./useGeoLocation.js";
import { Locate, Layers, Maximize2 } from "lucide-react";

// Rabat medina center — fallback when no GPS
const RABAT_CENTER = [34.0252, -6.8340];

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
    .leaflet-container { background: #1C1410 !important; font-family: 'Inter', sans-serif !important; }
    .leaflet-control-layers {
      background: #271C16 !important;
      border: 1px solid #4A3B2D !important;
      color: #EDE1CC !important;
      border-radius: 8px !important;
      box-shadow: 0 4px 16px rgba(0,0,0,0.4) !important;
      padding: 6px 10px !important;
    }
    .leaflet-control-layers-expanded {
      padding: 10px 14px !important;
    }
    .leaflet-control-layers-base label {
      font-size: 12px !important;
      margin-bottom: 4px !important;
      cursor: pointer !important;
      display: flex !important;
      align-items: center !important;
      gap: 6px !important;
    }
    .leaflet-control-attribution { background: #1C1410bb !important; color: #6B5D4F !important; font-size: 9px !important; }
    .leaflet-control-zoom a { background: #271C16 !important; color: #EDE1CC !important; border-color: #4A3B2D !important; }
    .rifqa-you-pulse {
      border-radius: 50%;
      background: rgba(239,194,107,0.3);
      animation: rifqa-pulse 2s ease-out infinite;
    }
    @keyframes rifqa-pulse {
      0%   { transform: scale(0.4); opacity: 1; }
      100% { transform: scale(2.6); opacity: 0; }
    }
  `;
  document.head.appendChild(s);
}

export default function RealMap({ members, suggestion }) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const markersRef = useRef({});
  const accuracyCirclesRef = useRef({});
  const suggMarkerRef = useRef(null);
  const pulseLayerRef = useRef(null);
  const hasFittedBounds = useRef(false);

  // ── Init map + layer controls ─────────────────────────────────────────────
  useEffect(() => {
    injectMapStyles();
    if (mapRef.current) return;

    // Tile Layers
    const satelliteLayer = L.tileLayer(
      "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
      { attribution: "Tiles © Esri", maxZoom: 19 }
    );

    const streetLayer = L.tileLayer(
      "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
      { attribution: "© OpenStreetMap", maxZoom: 19 }
    );

    const darkLayer = L.tileLayer(
      "https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png",
      { attribution: "© CARTO / OSM", maxZoom: 19 }
    );

    const map = L.map(containerRef.current, {
      center: RABAT_CENTER,
      zoom: 17,
      maxZoom: 19,
      minZoom: 3,
      zoomControl: true,
      attributionControl: true,
      layers: [satelliteLayer], // Satellite as default for maximum reality
    });

    // Layer switcher control (Satellite, Dark, Street)
    L.control.layers(
      {
        "🛰️ Satellite (Réel)": satelliteLayer,
        "🌙 Dark Mode": darkLayer,
        "🗺️ Carte Rues": streetLayer,
      },
      null,
      { position: "topright", collapsed: false }
    ).addTo(map);

    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      markersRef.current = {};
      accuracyCirclesRef.current = {};
    };
  }, []);

  // ── Update member markers + accuracy circles ──────────────────────────────
  useEffect(() => {
    const map = mapRef.current;
    if (!map || members.length === 0) return;

    const currentIds = new Set(members.map((m) => m.id));

    // Remove stale markers & circles
    Object.keys(markersRef.current).forEach((id) => {
      if (!currentIds.has(id)) {
        markersRef.current[id].remove();
        delete markersRef.current[id];
        if (accuracyCirclesRef.current[id]) {
          accuracyCirclesRef.current[id].remove();
          delete accuracyCirclesRef.current[id];
        }
      }
    });

    const youMember = members.find((m) => m.isYou);
    const youHasGps = youMember && youMember.lat != null && youMember.lng != null;
    const youLat = youHasGps ? youMember.lat : RABAT_CENTER[0];
    const youLng = youHasGps ? youMember.lng : RABAT_CENTER[1];

    const latLngs = [];

    members.forEach((m) => {
      let lat, lng;

      if (!m.isBot && m.lat != null && m.lng != null) {
        lat = m.lat;
        lng = m.lng;
      } else {
        // Offset for bots or simulated members
        const offsetLat = ((50 - (m.y ?? 50)) / 100) * 0.003; // reduced offset (~100m spread)
        const offsetLng = (((m.x ?? 50) - 50) / 100) * 0.003;
        lat = youLat + offsetLat;
        lng = youLng + offsetLng;
      }

      latLngs.push([lat, lng]);

      // Draw accuracy circle if available (shows actual GPS precision margin)
      if (m.accuracy) {
        if (accuracyCirclesRef.current[m.id]) {
          accuracyCirclesRef.current[m.id].setLatLng([lat, lng]);
          accuracyCirclesRef.current[m.id].setRadius(m.accuracy);
        } else {
          accuracyCirclesRef.current[m.id] = L.circle([lat, lng], {
            radius: m.accuracy,
            color: m.color,
            fillColor: m.color,
            fillOpacity: 0.08,
            weight: 1,
            dashArray: "3, 3",
          }).addTo(map);
        }
      }

      // Draw/Update member marker
      if (markersRef.current[m.id]) {
        markersRef.current[m.id].setLatLng([lat, lng]);
      } else {
        const marker = L.circleMarker([lat, lng], {
          radius: m.isYou ? 10 : 8,
          fillColor: m.color,
          color: "#1C1410",
          weight: m.isYou ? 3 : 2,
          fillOpacity: 0.95,
        })
          .bindTooltip(m.name + (m.isYou ? " (Vous)" : ""), {
            permanent: true,
            direction: "top",
            offset: [0, m.isYou ? -14 : -11],
            className: "rifqa-tooltip",
          })
          .addTo(map);
        markersRef.current[m.id] = marker;
      }

      // Animated pulse ring for "You"
      if (m.isYou && m.gpsLive && m.lat != null) {
        if (pulseLayerRef.current) pulseLayerRef.current.remove();
        pulseLayerRef.current = L.marker([lat, lng], {
          icon: L.divIcon({
            className: "",
            html: `<div class="rifqa-you-pulse" style="width:44px;height:44px;margin:-22px 0 0 -22px;"></div>`,
            iconSize: [0, 0],
          }),
          interactive: false,
          zIndexOffset: -100,
        }).addTo(map);
      }
    });

    // Auto-fit bounds on initial load (allowing zoom up to 18 for close proximity)
    if (!hasFittedBounds.current && latLngs.length > 0) {
      if (latLngs.length > 1) {
        map.fitBounds(L.latLngBounds(latLngs).pad(0.15), { animate: true, maxZoom: 18 });
      } else {
        map.setView(latLngs[0], 17, { animate: true });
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
          width: 34px; height: 34px; margin: -17px 0 0 -17px;
          background: #D9A441; border: 3px solid #EFC26B;
          border-radius: 50% 50% 50% 0; transform: rotate(-45deg);
          box-shadow: 0 4px 16px rgba(217,164,65,0.7);
        "></div>`,
        iconSize: [0, 0],
      }),
    })
      .bindTooltip(`📍 ${suggestion.name}`, {
        permanent: true,
        direction: "top",
        offset: [0, -22],
        className: "rifqa-tooltip",
      })
      .addTo(map);

    map.panTo([ll.lat, ll.lng], { animate: true });
  }, [suggestion]);

  // Recenter actions for the user
  const handleRecenterMe = () => {
    const map = mapRef.current;
    if (!map) return;
    const you = members.find((m) => m.isYou && m.lat != null);
    if (you) {
      map.setView([you.lat, you.lng], 18, { animate: true });
    } else if (members.length > 0) {
      const first = members[0];
      if (first.lat) map.setView([first.lat, first.lng], 17, { animate: true });
    }
  };

  const handleFitAll = () => {
    const map = mapRef.current;
    if (!map || members.length === 0) return;
    const pts = members.map((m) => [m.lat ?? RABAT_CENTER[0], m.lng ?? RABAT_CENTER[1]]);
    if (pts.length > 1) {
      map.fitBounds(L.latLngBounds(pts).pad(0.15), { animate: true, maxZoom: 18 });
    } else {
      map.setView(pts[0], 17, { animate: true });
    }
  };

  return (
    <div style={{ position: "relative", width: "100%", height: 360, borderRadius: 10, overflow: "hidden" }}>
      <div ref={containerRef} style={{ width: "100%", height: "100%" }} />

      {/* Custom Map Action Overlay Buttons */}
      <div style={{
        position: "absolute", bottom: 12, left: 12, zIndex: 1000,
        display: "flex", gap: 8
      }}>
        <button
          onClick={handleRecenterMe}
          title="Centrer sur moi (Zoom max)"
          style={{
            background: "#271C16", border: "1px solid #4A3B2D", color: "#EDE1CC",
            borderRadius: 8, padding: "6px 12px", cursor: "pointer", fontSize: 11,
            display: "flex", alignItems: "center", gap: 6, boxShadow: "0 2px 8px rgba(0,0,0,0.4)",
            fontWeight: 600
          }}
        >
          <Locate size={14} color="#EFC26B" /> Sur moi
        </button>

        <button
          onClick={handleFitAll}
          title="Voir tout le groupe"
          style={{
            background: "#271C16", border: "1px solid #4A3B2D", color: "#EDE1CC",
            borderRadius: 8, padding: "6px 12px", cursor: "pointer", fontSize: 11,
            display: "flex", alignItems: "center", gap: 6, boxShadow: "0 2px 8px rgba(0,0,0,0.4)",
            fontWeight: 600
          }}
        >
          <Maximize2 size={13} color="#7FB3A3" /> Tout le groupe
        </button>
      </div>
    </div>
  );
}
