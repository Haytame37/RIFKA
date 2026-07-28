import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

const RABAT_CENTER = [34.0252, -6.834];

function makeIcon(color, isYou, size = 14, isStray = false) {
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

export default function MapView({ members, meetingPoint, proposals = [], myUid, isPickingRDV, tempRDVPoint, strayMemberIds = new Set(), viewMode = "map", onMapClick, onVote }) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const markersRef = useRef({});
  const accCirclesRef = useRef({});
  const suggMarkerRef = useRef(null);
  const propMarkersRef = useRef({});
  const tempMarkerRef = useRef(null);
  const routePolylinesRef = useRef({});
  const hasFittedRef = useRef(false);
  const lastPannedMPRef = useRef(null);

  useEffect(() => {
    if (mapRef.current) return;

    // Google Maps Layers + OSM Fallback
    const googleHybrid = L.tileLayer(
      "https://mt0.google.com/vt/lyrs=y&hl=fr&x={x}&y={y}&z={z}",
      { attribution: "© Google", maxZoom: 20 }
    );
    const googleStreets = L.tileLayer(
      "https://mt0.google.com/vt/lyrs=m&hl=fr&x={x}&y={y}&z={z}",
      { attribution: "© Google", maxZoom: 20 }
    );
    const osm = L.tileLayer(
      "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
      { attribution: "© OpenStreetMap", maxZoom: 19 }
    );

    const map = L.map(containerRef.current, {
      center: RABAT_CENTER, zoom: 16,
      maxZoom: 19, minZoom: 3,
      zoomControl: false,
      attributionControl: true,
      layers: [googleHybrid],
    });

    L.control.layers(
      { "🛰️ Google Hybride": googleHybrid, "🗺️ Google Plan": googleStreets, "🌍 OpenStreetMap": osm },
      null, { position: "topright", collapsed: true }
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
    if (!map || members.length === 0) return;

    const currentIds = new Set(members.map((m) => m.id));

    Object.keys(markersRef.current).forEach((id) => {
      if (!currentIds.has(id)) {
        markersRef.current[id].remove();
        delete markersRef.current[id];
        if (accCirclesRef.current[id]) { accCirclesRef.current[id].remove(); delete accCirclesRef.current[id]; }
      }
    });

    const youMember = members.find((m) => m.isYou);
    const youLat = youMember?.lat ?? RABAT_CENTER[0];
    const youLng = youMember?.lng ?? RABAT_CENTER[1];
    const grouped = {};
    const latLngs = [];

    members.forEach((m) => {
      let lat = m.lat, lng = m.lng;
      if (lat == null || lng == null) {
        // Position par défaut légèrement aléatoire si pas de GPS
        lat = youLat + (Math.random() - 0.5) * 0.0002;
        lng = youLng + (Math.random() - 0.5) * 0.0002;
      }

      // "Spiderfy" : regrouper les positions identiques (à 11m près)
      const gridKey = `${lat.toFixed(4)},${lng.toFixed(4)}`;
      if (!grouped[gridKey]) grouped[gridKey] = 0;
      const count = grouped[gridKey];
      grouped[gridKey]++;

      // Si quelqu'un est déjà à cette position, on le décale légèrement en spirale
      if (count > 0) {
        const angle = count * 1.5;
        const radius = 0.00006 * (1 + Math.floor(count / 5)); // environ 6 mètres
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
            radius: m.accuracy, color: m.color, fillColor: m.color,
            fillOpacity: 0.07, weight: 1, dashArray: "4 4"
          }).addTo(map);
        }
      }

      const isStray = strayMemberIds.has(m.id);

      // Marker
      if (markersRef.current[m.id]) {
        markersRef.current[m.id].setLatLng([lat, lng]).setIcon(makeIcon(m.color, m.isYou, 14, isStray));
      } else {
        markersRef.current[m.id] = L.marker([lat, lng], {
          icon: makeIcon(m.color, m.isYou, 14, isStray),
          zIndexOffset: m.isYou ? 1000 : 0
        })
          .bindTooltip(isStray ? `⚠️ ${m.name} (Éloigné)` : (m.isYou ? `${m.name} (Vous)` : m.name), {
            permanent: true, direction: "top",
            offset: [0, -20], className: isStray ? "rifqa-tooltip rifqa-stray-tooltip" : "rifqa-tooltip"
          })
          .addTo(map);
      }
    });

    const hasRealLocation = members.some(m => m.lat != null);

    if (!hasFittedRef.current && hasRealLocation) {
      hasFittedRef.current = true;
      const realPts = latLngs.filter((_, i) => members[i].lat != null);
      if (realPts.length > 1) {
        map.fitBounds(L.latLngBounds(realPts).pad(0.2), { animate: true, maxZoom: 18 });
      } else if (realPts.length === 1) {
        map.setView(realPts[0], 17, { animate: true });
      }
    }
  }, [members]);

  // ── Proposals map markers (Multi-RDV + Vote rendering) ─────────────────────
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const currentPropIds = new Set(proposals.map(p => p.id));
    Object.keys(propMarkersRef.current).forEach(id => {
      if (!currentPropIds.has(id)) {
        propMarkersRef.current[id].remove();
        delete propMarkersRef.current[id];
      }
    });

    proposals.forEach(p => {
      if (!p.lat || !p.lng) return;
      const votesCount = p.votes?.length || 0;
      const isLeader = meetingPoint && meetingPoint.proposalId === p.id;
      const hasVoted = myUid && p.votes?.includes(myUid);

      const color = isLeader ? "linear-gradient(135deg,#F59E0B,#EF4444)" : "linear-gradient(135deg,#6366F1,#8B5CF6)";
      const labelText = isLeader
        ? `⭐ RDV Leader : ${p.name} (👍 ${votesCount})`
        : `📍 ${p.name} (${p.proposedBy} • 👍 ${votesCount})`;

      const html = `
        <div style="position:relative;width:40px;height:40px;margin:-40px 0 0 -20px">
          ${isLeader ? `<div style="position:absolute;inset:-4px;border-radius:50%;background:rgba(245,158,11,0.35);animation:pulse-ring 1.8s ease-out infinite"></div>` : ""}
          <div style="
            position:absolute;left:50%;top:50%;
            width:${isLeader ? 28 : 22}px;height:${isLeader ? 28 : 22}px;
            background:${color};
            border:${isLeader ? "3px solid #FFF" : "2px solid rgba(255,255,255,0.9)"};
            border-radius:50% 50% 50% 0;
            transform:translate(-50%,-50%) rotate(-45deg);
            box-shadow:0 4px 14px ${isLeader ? "rgba(245,158,11,0.6)" : "rgba(99,102,241,0.5)"};
            display:flex;align-items:center;justify-content:center;
          "></div>
        </div>
      `;

      if (propMarkersRef.current[p.id]) {
        propMarkersRef.current[p.id].setLatLng([p.lat, p.lng]);
        propMarkersRef.current[p.id].setIcon(L.divIcon({ className: "", html, iconSize: [0, 0] }));
        propMarkersRef.current[p.id].setTooltipContent(labelText);
      } else {
        const m = L.marker([p.lat, p.lng], {
          icon: L.divIcon({ className: "", html, iconSize: [0, 0] }),
          zIndexOffset: isLeader ? 2500 : 1800,
        })
          .bindTooltip(labelText, {
            permanent: true, direction: "top",
            offset: [0, -28], className: isLeader ? "rifqa-tooltip rifqa-rdv-tooltip" : "rifqa-tooltip"
          })
          .addTo(map);

        if (onVote) {
          m.on("click", () => onVote(p.id));
        }

        propMarkersRef.current[p.id] = m;
      }
    });

    if (meetingPoint?.lat && meetingPoint?.lng) {
      const key = `${meetingPoint.lat},${meetingPoint.lng}`;
      if (lastPannedMPRef.current !== key) {
        lastPannedMPRef.current = key;
        map.panTo([meetingPoint.lat, meetingPoint.lng], { animate: true, duration: 0.8 });
      }
    }
  }, [proposals, meetingPoint, myUid, onVote]);

  // ── Pedestrian Routing to RDV — Each device routes for itself + other members ──
  const [myRouteInfo, setMyRouteInfo] = useState(null);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    // Clear routes if no active RDV
    if (!meetingPoint || !meetingPoint.lat || !meetingPoint.lng || meetingPoint.cleared) {
      Object.values(routePolylinesRef.current).forEach(p => p.remove());
      routePolylinesRef.current = {};
      setMyRouteInfo(null);
      return;
    }

    const { lat: destLat, lng: destLng } = meetingPoint;

    // Remove polylines for members who left
    const activeMemberIds = new Set(members.map(m => m.id));
    Object.keys(routePolylinesRef.current).forEach(id => {
      if (!activeMemberIds.has(id)) {
        routePolylinesRef.current[id].remove();
        delete routePolylinesRef.current[id];
      }
    });

    // Helper: fetch best pedestrian route via OSRM (GraphHopper foot profile as primary)
    async function fetchRoute(fromLat, fromLng) {
      // Primary: GraphHopper free public API — most accurate pedestrian routing
      // Uses Dijkstra shortest path on pedestrian network (avoids walls, follows pavements)
      const ghUrl = `https://graphhopper.com/api/1/route?point=${fromLat},${fromLng}&point=${destLat},${destLng}&profile=foot&points_encoded=false&locale=fr&key=LijBPDQGfu7Iiq80ebFCtWMuznIlApHp`;
      try {
        const res = await fetch(ghUrl, { signal: AbortSignal.timeout(6000) });
        if (res.ok) {
          const data = await res.json();
          const path = data.paths?.[0];
          if (path) {
            const latLngs = path.points.coordinates.map(c => [c[1], c[0]]);
            const distM = Math.round(path.distance);
            const durMin = Math.max(1, Math.round(path.time / 60000));
            return { latLngs, distM, durMin };
          }
        }
      } catch (_) {}

      // Fallback: OSRM foot profile with explicit shortest weighting
      try {
        const url = `https://router.project-osrm.org/route/v1/foot/${fromLng},${fromLat};${destLng},${destLat}?overview=full&geometries=geojson&alternatives=false&continue_straight=false`;
        const res = await fetch(url, { signal: AbortSignal.timeout(6000) });
        if (res.ok) {
          const data = await res.json();
          const r = data.routes?.[0];
          if (r) {
            const latLngs = r.geometry.coordinates.map(c => [c[1], c[0]]);
            const distM = Math.round(r.distance);
            const durMin = Math.max(1, Math.round(r.duration / 60));
            return { latLngs, distM, durMin };
          }
        }
      } catch (_) {}

      return null;
    }

    // Route each member who has a GPS position
    members.forEach(async (m) => {
      if (!m.lat || !m.lng) return;

      // Avoid routing if already at destination (< 30m)
      const dLat = m.lat - destLat, dLng = m.lng - destLng;
      const approxMeters = Math.sqrt(dLat * dLat + dLng * dLng) * 111000;
      if (approxMeters < 30) {
        if (routePolylinesRef.current[m.id]) {
          routePolylinesRef.current[m.id].remove();
          delete routePolylinesRef.current[m.id];
        }
        if (m.isYou) setMyRouteInfo("🎯 Vous êtes arrivé !");
        return;
      }

      const result = await fetchRoute(m.lat, m.lng);

      let latLngs = result?.latLngs || [[m.lat, m.lng], [destLat, destLng]];
      const distStr = result
        ? (result.distM >= 1000 ? `${(result.distM / 1000).toFixed(1)} km` : `${result.distM} m`)
        : "~";
      const durStr = result ? `${result.durMin} min` : "?";
      const tooltipText = `🚶 ${m.isYou ? "Vous" : m.name} : ${distStr} (${durStr} à pied)`;

      if (m.isYou) {
        setMyRouteInfo(`${distStr} • ${durStr} à pied`);
      }

      const style = {
        color: m.isYou ? "#6366F1" : (m.color || "#94A3B8"),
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
      .bindTooltip(name ? `🎯 ${name}` : "🎯 Point choisi", {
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
            position: "absolute", top: 80, left: "50%", transform: "translateX(-50%)",
            zIndex: 800, cursor: "pointer",
            background: "linear-gradient(135deg, rgba(15, 18, 30, 0.95), rgba(99, 102, 241, 0.95))",
            backdropFilter: "blur(14px)",
            border: "1px solid rgba(255,255,255,0.25)",
            borderRadius: 22, padding: "8px 20px",
            display: "flex", alignItems: "center", gap: 10,
            boxShadow: "0 8px 30px rgba(0,0,0,0.6), 0 0 20px rgba(99,102,241,0.4)",
            animation: "ping-enter 0.35s cubic-bezier(0.22,1,0.36,1)",
            whiteSpace: "nowrap", maxWidth: "90vw",
          }}
        >
          <span style={{ fontSize: 18 }}>📍</span>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontWeight: 800, fontSize: 13, color: "white", overflow: "hidden", textOverflow: "ellipsis" }}>
              RDV : {meetingPoint.name}
            </div>
            {myRouteInfo && (
              <div style={{ fontSize: 11, color: "#A5B4FC", fontWeight: 700, display: "flex", alignItems: "center", gap: 4, marginTop: 1 }}>
                <span>🚶 Votre trajet :</span> {myRouteInfo}
              </div>
            )}
          </div>
          <span style={{ fontSize: 11, background: "rgba(255,255,255,0.15)", padding: "4px 8px", borderRadius: 10, color: "white", fontWeight: 700, marginLeft: 4 }}>
            Centrer ›
          </span>
        </div>
      )}

      {/* Map action buttons */}
      <div style={{
        position: "absolute", top: 100, right: 16, zIndex: 800,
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

        <button onClick={centerOnMe} title="Centrer sur moi" style={{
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

        <button onClick={fitAll} title="Voir tout le groupe" style={{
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
          <button onClick={centerOnRDV} title="Voir le point de RDV" style={{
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
