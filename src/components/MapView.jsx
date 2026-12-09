import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { escapeHtml, safeColor } from "../lib/html.js";
import { haversineMeters } from "../lib/geo.js";
import { fetchWalkingRoute } from "../lib/routing.js";
import { TILE_LAYERS } from "../lib/maps.js";
import { lastSeenLabel } from "../lib/presence.js";

// Re-route a member only when they moved this far from where their last route started.
const REROUTE_SELF_M = 25;
const REROUTE_OTHERS_M = 60;

const RABAT_CENTER = [34.0252, -6.834];

function makeIcon(rawColor, isYou, size = 14, isStray = false) {
  const color = safeColor(rawColor);
  return L.divIcon({
    className: "",
    html: `
      <div style="position:relative;width:${size * 2 + 8}px;height:${size * 2 + 8}px;margin:-${size + 4}px 0 0 -${size + 4}px;">
        ${isYou ? `<div style="position:absolute;inset:0;border-radius:50%;background:${color};opacity:0.25;animation:pulse-ring 2s ease-out infinite;"></div>` : ""}
        ${isStray ? `<div style="position:absolute;inset:-6px;border-radius:50%;border:2px solid #EF4444;background:rgba(239,68,68,0.25);animation:pulse-ring 1.2s ease-out infinite;"></div>` : ""}
        <div style="
          position:absolute;inset:${isYou ? 4 : 6}px;
          border-radius:50%;
          background:${isStray ? "#EF4444" : color};
          border:2.5px solid rgba(255,255,255,0.9);
          box-shadow:0 0 0 1px rgba(0,0,0,0.3), 0 4px 12px rgba(0,0,0,0.4);
          display:flex;align-items:center;justify-content:center;
        ">
          ${isStray ? `<span style="font-size:10px">⚠️</span>` : ""}
        </div>
      </div>
    `,
    iconSize: [0, 0],
  });
}

export default function MapView({ members, meetingPoint, isPickingRDV, tempRDVPoint, strayMemberIds = new Set(), viewMode = "map", onMapClick }) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const markersRef = useRef({});
  const accCirclesRef = useRef({});
  const rdvMarkerRef = useRef(null);
  const tempMarkerRef = useRef(null);
  const routePolylinesRef = useRef({});
  const hasFittedRef = useRef(false);
  const lastPannedMPRef = useRef(null);

  useEffect(() => {
    if (mapRef.current) return;

    // Tile layers come from src/lib/maps.js (VITE_TILE_URL in production)
    const osm = L.tileLayer(TILE_LAYERS.street.url, {
      attribution: TILE_LAYERS.street.attribution, maxZoom: TILE_LAYERS.street.maxZoom,
    });
    const satellite = L.tileLayer(TILE_LAYERS.satellite.url, {
      attribution: TILE_LAYERS.satellite.attribution, maxZoom: TILE_LAYERS.satellite.maxZoom,
    });

    const map = L.map(containerRef.current, {
      center: RABAT_CENTER, zoom: 16,
      maxZoom: 19, minZoom: 3,
      zoomControl: false,
      attributionControl: true,
      layers: [osm],
    });

    L.control.layers(
      { "🗺️ Plan": osm, "🛰️ Satellite": satellite },
      null, { position: "topleft", collapsed: true } // topright sat on top of the zoom buttons
    ).addTo(map);

    mapRef.current = map;
    return () => { map.remove(); mapRef.current = null; };
  }, []);

  // Invalidate map size whenever map view becomes active
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (viewMode === "map") {
      setTimeout(() => {
        map.invalidateSize();
      }, 100);
    }
  }, [viewMode]);

  // ── Map click listener during RDV selection mode ───────────────────────────
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const handleMapClick = (e) => {
      if (onMapClick) {
        onMapClick({ lat: e.latlng.lat, lng: e.latlng.lng });
      }
    };

    if (isPickingRDV) {
      map.on("click", handleMapClick);
      map.getContainer().style.cursor = "crosshair";
    } else {
      map.off("click", handleMapClick);
      map.getContainer().style.cursor = "";
    }

    return () => {
      map.off("click", handleMapClick);
      if (map.getContainer()) map.getContainer().style.cursor = "";
    };
  }, [isPickingRDV, onMapClick]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    // Members without a GPS fix are listed in the member sheet but get no marker:
    // drawing them at a made-up position would be misleading in a safety app.
    const located = members.filter((m) => m.lat != null && m.lng != null);
    const locatedIds = new Set(located.map((m) => m.id));

    Object.keys(markersRef.current).forEach((id) => {
      if (!locatedIds.has(id)) {
        markersRef.current[id].remove();
        delete markersRef.current[id];
      }
    });
    Object.keys(accCirclesRef.current).forEach((id) => {
      if (!locatedIds.has(id)) {
        accCirclesRef.current[id].remove();
        delete accCirclesRef.current[id];
      }
    });

    const grouped = {};
    const latLngs = [];

    located.forEach((m) => {
      let lat = m.lat, lng = m.lng;

      // "Spiderfy": members at the same spot (~11 m grid) are fanned out in a spiral
      const gridKey = `${lat.toFixed(4)},${lng.toFixed(4)}`;
      const count = grouped[gridKey] ?? 0;
      grouped[gridKey] = count + 1;
      if (count > 0) {
        const angle = count * 1.5;
        const radius = 0.00006 * (1 + Math.floor(count / 5)); // about 6 metres
        lat += Math.cos(angle) * radius;
        lng += Math.sin(angle) * radius;
      }

      latLngs.push([lat, lng]);

      // Accuracy circle
      if (m.accuracy && m.accuracy < 500) {
        if (accCirclesRef.current[m.id]) {
          accCirclesRef.current[m.id].setLatLng([lat, lng]).setRadius(m.accuracy);
        } else {
          accCirclesRef.current[m.id] = L.circle([lat, lng], {
            radius: m.accuracy, color: safeColor(m.color), fillColor: safeColor(m.color),
            fillOpacity: 0.07, weight: 1, dashArray: "4 4"
          }).addTo(map);
        }
      } else if (accCirclesRef.current[m.id]) {
        accCirclesRef.current[m.id].remove();
        delete accCirclesRef.current[m.id];
      }

      const isStray = strayMemberIds.has(m.id);
      const away = m.status === "stale" || m.status === "offline";
      const name = escapeHtml(m.name);
      // A member without updates keeps their LAST position, greyed, with its age
      const label = away
        ? `${name} · ${escapeHtml(lastSeenLabel(m.lastSeen))}`
        : isStray ? `⚠️ ${name} (Éloigné)` : (m.isYou ? `${name} (Vous)` : name);
      const iconColor = away ? "#94A3B8" : m.color;
      const tooltipClass = isStray ? "rifqa-tooltip rifqa-stray-tooltip" : "rifqa-tooltip";

      const existing = markersRef.current[m.id];
      if (existing) {
        existing.setLatLng([lat, lng]).setIcon(makeIcon(iconColor, m.isYou, 14, isStray && !away));
        // Rebind so the label and its stray styling follow the member's state
        if (existing.getTooltip()?.options.className !== tooltipClass) {
          existing.unbindTooltip().bindTooltip(label, {
            permanent: true, direction: "top", offset: [0, -20], className: tooltipClass,
          });
        } else {
          existing.setTooltipContent(label);
        }
      } else {
        markersRef.current[m.id] = L.marker([lat, lng], {
          icon: makeIcon(iconColor, m.isYou, 14, isStray && !away),
          zIndexOffset: m.isYou ? 1000 : 0,
          title: m.name,
        })
          .bindTooltip(label, { permanent: true, direction: "top", offset: [0, -20], className: tooltipClass })
          .addTo(map);
      }
    });

    if (!hasFittedRef.current && latLngs.length > 0) {
      hasFittedRef.current = true;
      if (latLngs.length > 1) {
        map.fitBounds(L.latLngBounds(latLngs).pad(0.2), { animate: true, maxZoom: 18 });
      } else {
        map.setView(latLngs[0], 17, { animate: true });
      }
    }
  }, [members, strayMemberIds]);

  // ── Single Group RDV Map Marker ─────────────────────────────────────────────
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (rdvMarkerRef.current) {
      rdvMarkerRef.current.remove();
      rdvMarkerRef.current = null;
    }

    if (meetingPoint?.lat && meetingPoint?.lng && !meetingPoint.cleared) {
      const labelText = `🎯 POINT DE RDV : ${escapeHtml(meetingPoint.name || "Point de RDV")} (par ${escapeHtml(meetingPoint.setBy || "un membre")})`;

      const html = `
        <div style="position:relative;width:64px;height:64px;margin:-64px 0 0 -32px;pointer-events:auto;cursor:pointer">
          <div style="position:absolute;inset:-14px;border-radius:50%;background:rgba(99,102,241,0.45);animation:pulse-ring 1.8s ease-out infinite"></div>
          <div style="position:absolute;inset:-6px;border-radius:50%;background:rgba(168,85,247,0.35);animation:pulse-ring 1.8s ease-out infinite 0.6s"></div>
          <div style="
            position:absolute;left:50%;top:50%;
            width:44px;height:44px;
            background:linear-gradient(135deg, #4F46E5, #7C3AED);
            border:4px solid #FFFFFF;
            border-radius:50% 50% 50% 0;
            transform:translate(-50%,-50%) rotate(-45deg);
            box-shadow:0 12px 30px rgba(99,102,241,0.9), 0 0 25px rgba(255,255,255,0.6);
            display:flex;align-items:center;justify-content:center;
          ">
            <span style="transform:rotate(45deg);font-size:22px;filter:drop-shadow(0 2px 4px rgba(0,0,0,0.5))">📍</span>
          </div>
        </div>
      `;

      rdvMarkerRef.current = L.marker([meetingPoint.lat, meetingPoint.lng], {
        icon: L.divIcon({ className: "", html, iconSize: [0, 0] }),
        zIndexOffset: 4000,
      })
        .bindTooltip(labelText, {
          permanent: true, direction: "top",
          offset: [0, -42], className: "rifqa-tooltip rifqa-rdv-tooltip"
        })
        .addTo(map);

      const key = `${meetingPoint.lat},${meetingPoint.lng}`;
      if (lastPannedMPRef.current !== key) {
        lastPannedMPRef.current = key;
        map.panTo([meetingPoint.lat, meetingPoint.lng], { animate: true, duration: 0.8 });
      }
    }
  }, [meetingPoint]);

  // ── Pedestrian Routing to RDV — Each device routes for itself + other members ──
  const [myRouteInfo, setMyRouteInfo] = useState(null);

  // Per-member cache: { origin: {lat,lng}, destKey, result }. Without it every GPS
  // update from any member re-requested a route for every member on every device.
  const routeCacheRef = useRef({});

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    // Clear routes if no active RDV
    if (!meetingPoint || meetingPoint.lat == null || meetingPoint.lng == null || meetingPoint.cleared) {
      Object.values(routePolylinesRef.current).forEach(p => p.remove());
      routePolylinesRef.current = {};
      routeCacheRef.current = {};
      setMyRouteInfo(null);
      return;
    }

    const { lat: destLat, lng: destLng } = meetingPoint;
    const destKey = `${destLat},${destLng}`;

    // Remove polylines for members who left
    const activeMemberIds = new Set(members.map(m => m.id));
    Object.keys(routePolylinesRef.current).forEach(id => {
      if (!activeMemberIds.has(id)) {
        routePolylinesRef.current[id].remove();
        delete routePolylinesRef.current[id];
        delete routeCacheRef.current[id];
      }
    });

    const draw = (m, result) => {
      const latLngs = result?.latLngs || [[m.lat, m.lng], [destLat, destLng]];
      const distStr = result
        ? (result.distM >= 1000 ? `${(result.distM / 1000).toFixed(1)} km` : `${result.distM} m`)
        : "~";
      const durStr = result ? `${result.durMin} min` : "?";
      const tooltipText = `🚶 ${m.isYou ? "Vous" : escapeHtml(m.name)} : ${distStr} (${durStr} à pied)`;

      if (m.isYou) setMyRouteInfo(`${distStr} • ${durStr} à pied`);

      const style = {
        color: m.isYou ? "#6366F1" : safeColor(m.color),
        weight: m.isYou ? 5 : 3,
        opacity: m.isYou ? 0.95 : 0.55,
        dashArray: m.isYou ? null : "8, 10",
        lineCap: "round",
        lineJoin: "round",
      };

      if (routePolylinesRef.current[m.id]) {
        routePolylinesRef.current[m.id].setLatLngs(latLngs).setStyle(style).setTooltipContent(tooltipText);
      } else {
        routePolylinesRef.current[m.id] = L.polyline(latLngs, style)
          .bindTooltip(tooltipText, {
            permanent: m.isYou,
            sticky: !m.isYou,
            direction: "center",
            className: m.isYou ? "rifqa-tooltip rifqa-rdv-tooltip" : "rifqa-tooltip"
          })
          .addTo(map);
      }
    };

    members.forEach(async (m) => {
      if (m.lat == null || m.lng == null) return;
      // No route from a position that is no longer being updated
      if (m.status === "stale" || m.status === "offline") {
        routePolylinesRef.current[m.id]?.remove();
        delete routePolylinesRef.current[m.id];
        delete routeCacheRef.current[m.id];
        return;
      }

      // Already at the meeting point
      if (haversineMeters(m.lat, m.lng, destLat, destLng) < 30) {
        if (routePolylinesRef.current[m.id]) {
          routePolylinesRef.current[m.id].remove();
          delete routePolylinesRef.current[m.id];
        }
        delete routeCacheRef.current[m.id];
        if (m.isYou) setMyRouteInfo("🎯 Vous êtes arrivé !");
        return;
      }

      const cached = routeCacheRef.current[m.id];
      const threshold = m.isYou ? REROUTE_SELF_M : REROUTE_OTHERS_M;
      const stillValid = cached && cached.destKey === destKey &&
        haversineMeters(cached.origin.lat, cached.origin.lng, m.lat, m.lng) < threshold;
      if (stillValid) {
        if (cached.result !== undefined && !routePolylinesRef.current[m.id]) draw(m, cached.result);
        return;
      }

      // Mark as in flight so concurrent snapshots don't fire duplicate requests
      const entry = { origin: { lat: m.lat, lng: m.lng }, destKey, result: undefined };
      routeCacheRef.current[m.id] = entry;
      const result = await fetchWalkingRoute({ lat: m.lat, lng: m.lng }, { lat: destLat, lng: destLng });

      // Drop the answer if the meeting point changed or a newer request replaced this one
      if (routeCacheRef.current[m.id] !== entry || !mapRef.current) return;
      entry.result = result;
      draw(m, result);
    });
  }, [members, meetingPoint]);

  // ── Temporary selection marker during RDV selection ────────────────────────
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (tempMarkerRef.current) { tempMarkerRef.current.remove(); tempMarkerRef.current = null; }
    if (!isPickingRDV || !tempRDVPoint || !tempRDVPoint.lat) return;

    const { lat, lng, name } = tempRDVPoint;

    tempMarkerRef.current = L.marker([lat, lng], {
      icon: L.divIcon({
        className: "",
        html: `
          <div style="position:relative;width:48px;height:48px;margin:-48px 0 0 -24px">
            <div style="position:absolute;inset:0;border-radius:50%;background:rgba(239,68,68,0.3);animation:pulse-ring 1.5s ease-out infinite"></div>
            <div style="
              position:absolute;left:50%;top:50%;
              width:28px;height:28px;
              background:linear-gradient(135deg,#EF4444,#DC2626);
              border:3px solid white;
              border-radius:50% 50% 50% 0;
              transform:translate(-50%,-50%) rotate(-45deg);
              box-shadow:0 6px 20px rgba(239,68,68,0.6);
            "></div>
          </div>
        `,
        iconSize: [0, 0],
      }),
      zIndexOffset: 3000,
    })
      .bindTooltip(name ? `🎯 ${escapeHtml(name)}` : "🎯 Point choisi", {
        permanent: true, direction: "top",
        offset: [0, -32], className: "rifqa-tooltip"
      })
      .addTo(map);

    map.panTo([lat, lng], { animate: true });
  }, [isPickingRDV, tempRDVPoint]);

  const centerOnMe = () => {
    const you = members.find((m) => m.isYou && m.lat);
    if (you && mapRef.current) mapRef.current.setView([you.lat, you.lng], 18, { animate: true });
  };

  const fitAll = () => {
    const map = mapRef.current;
    if (!map || members.length === 0) return;
    const pts = members.filter(m => m.lat).map((m) => [m.lat, m.lng]);
    if (pts.length > 1) map.fitBounds(L.latLngBounds(pts).pad(0.15), { animate: true, maxZoom: 18 });
    else if (pts.length === 1) map.setView(pts[0], 17, { animate: true });
  };

  const centerOnRDV = () => {
    if (meetingPoint?.lat && meetingPoint?.lng && mapRef.current) {
      mapRef.current.setView([meetingPoint.lat, meetingPoint.lng], 17, { animate: true });
    }
  };

  const hasActiveMeetingPoint = meetingPoint && meetingPoint.lat && !meetingPoint.cleared;

  return (
    <div style={{ position: "relative", width: "100%", height: "100%" }}>
      <div ref={containerRef} style={{ width: "100%", height: "100%" }} />

      {/* RDV Active Banner */}
      {hasActiveMeetingPoint && (
        <div
          onClick={centerOnRDV}
          style={{
            position: "absolute", top: 12, left: "50%", transform: "translateX(-50%)",
            zIndex: 800, cursor: "pointer",
            background: "linear-gradient(135deg, rgba(79, 70, 229, 0.98), rgba(124, 58, 237, 0.98))",
            backdropFilter: "blur(18px)",
            border: "2px solid rgba(255,255,255,0.4)",
            borderRadius: 24, padding: "10px 22px",
            display: "flex", alignItems: "center", gap: 12,
            boxShadow: "0 10px 40px rgba(99, 102, 241, 0.7), 0 0 25px rgba(255,255,255,0.3)",
            animation: "ping-enter 0.35s cubic-bezier(0.22,1,0.36,1)",
            whiteSpace: "nowrap", maxWidth: "92vw",
          }}
        >
          <div style={{
            width: 38, height: 38, borderRadius: 12,
            background: "rgba(255,255,255,0.25)",
            display: "flex", alignItems: "center", justifyContent: "center",
            fontSize: 22, boxShadow: "0 2px 10px rgba(0,0,0,0.2)"
          }}>
            📍
          </div>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontWeight: 800, fontSize: 14, color: "#FFFFFF", overflow: "hidden", textOverflow: "ellipsis", letterSpacing: "-0.01em" }}>
              RDV : {meetingPoint.name}
            </div>
            {myRouteInfo && (
              <div style={{ fontSize: 12, color: "#E0E7FF", fontWeight: 700, display: "flex", alignItems: "center", gap: 4, marginTop: 2 }}>
                <span>🚶 Trajet piéton :</span> <strong>{myRouteInfo}</strong>
              </div>
            )}
          </div>
          <span style={{
            fontSize: 12, background: "rgba(255,255,255,0.25)", border: "1px solid rgba(255,255,255,0.3)",
            padding: "6px 12px", borderRadius: 14, color: "white", fontWeight: 800, marginLeft: 4,
            boxShadow: "0 2px 8px rgba(0,0,0,0.2)"
          }}>
            Voir ›
          </span>
        </div>
      )}

      {/* Map action buttons */}
      <div style={{
        position: "absolute", top: 16, right: 16, zIndex: 800,
        display: "flex", flexDirection: "column", gap: 14
      }}>
        <div style={{ display: "flex", flexDirection: "column", borderRadius: 14, overflow: "hidden", boxShadow: "0 8px 24px rgba(0,0,0,0.3)" }}>
          <button onClick={() => mapRef.current?.zoomIn()} style={{
            width: 48, height: 48, background: "var(--surface)", border: "none", borderBottom: "1px solid var(--border2)",
            color: "var(--text)", fontSize: 24, fontWeight: 300, transition: "background 0.2s"
          }} onMouseEnter={e => e.currentTarget.style.background = "var(--surface2)"} onMouseLeave={e => e.currentTarget.style.background = "var(--surface)"}>
            +
          </button>
          <button onClick={() => mapRef.current?.zoomOut()} style={{
            width: 48, height: 48, background: "var(--surface)", border: "none",
            color: "var(--text)", fontSize: 24, fontWeight: 300, transition: "background 0.2s"
          }} onMouseEnter={e => e.currentTarget.style.background = "var(--surface2)"} onMouseLeave={e => e.currentTarget.style.background = "var(--surface)"}>
            −
          </button>
        </div>

        <button onClick={centerOnMe} title="Centrer sur moi" aria-label="Centrer sur moi" style={{
          width: 48, height: 48, borderRadius: 14,
          background: "var(--surface)", border: "1px solid var(--border2)",
          color: "var(--text)", display: "flex", alignItems: "center",
          justifyContent: "center", boxShadow: "0 8px 24px rgba(0,0,0,0.3)",
          fontSize: 22, transition: "background 0.2s"
        }} onMouseEnter={e => e.currentTarget.style.background = "var(--surface2)"}
          onMouseLeave={e => e.currentTarget.style.background = "var(--surface)"}
        >
          🎯
        </button>

        <button onClick={fitAll} title="Voir tout le groupe" aria-label="Voir tout le groupe" style={{
          width: 48, height: 48, borderRadius: 14,
          background: "var(--surface)", border: "1px solid var(--border2)",
          color: "var(--text)", display: "flex", alignItems: "center",
          justifyContent: "center", boxShadow: "0 8px 24px rgba(0,0,0,0.3)",
          fontSize: 22, transition: "background 0.2s"
        }} onMouseEnter={e => e.currentTarget.style.background = "var(--surface2)"}
          onMouseLeave={e => e.currentTarget.style.background = "var(--surface)"}
        >
          👥
        </button>

        {hasActiveMeetingPoint && (
          <button onClick={centerOnRDV} title="Voir le point de RDV" aria-label="Voir le point de RDV" style={{
            width: 48, height: 48, borderRadius: 14,
            background: "rgba(99,102,241,0.2)", border: "1px solid rgba(99,102,241,0.5)",
            color: "var(--accent2)", display: "flex", alignItems: "center",
            justifyContent: "center", boxShadow: "0 8px 24px rgba(99,102,241,0.3)",
            fontSize: 22, transition: "background 0.2s"
          }} onMouseEnter={e => e.currentTarget.style.background = "rgba(99,102,241,0.35)"}
            onMouseLeave={e => e.currentTarget.style.background = "rgba(99,102,241,0.2)"}
          >
            📍
          </button>
        )}
      </div>
    </div>
  );
}
