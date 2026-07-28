import React, { useState } from "react";
import { haversineKm, bearingDeg } from "./useGeoLocation.js";
import { Compass, ZoomIn, ZoomOut } from "lucide-react";

const PANEL = "#271C16";
const LINE = "#4A3B2D";
const SAND = "#EDE1CC";
const SAND_DIM = "#A69783";
const LANTERN = "#D9A441";
const LANTERN_BRIGHT = "#EFC26B";

export default function TacticalRadar({ members, onPing }) {
  const [maxRangeMeters, setMaxRangeMeters] = useState(100); // 100m default zoom
  const [pingedUsers, setPingedUsers] = useState({});

  const you = members.find((m) => m.isYou);
  const youLat = you?.lat ?? 34.0252;
  const youLng = you?.lng ?? -6.8340;

  // Calculate position of each member relative to YOU
  const relativeMembers = members.map((m) => {
    if (m.isYou) return { ...m, distMeters: 0, angleRad: 0 };

    const mLat = m.lat ?? youLat;
    const mLng = m.lng ?? youLng;

    const km = haversineKm(youLat, youLng, mLat, mLng);
    const distMeters = Math.round(km * 1000);
    const angleDeg = bearingDeg(youLat, youLng, mLat, mLng);
    // Convert bearing (0° = North, clockwise) to canvas radians (-90° = North)
    const angleRad = ((angleDeg - 90) * Math.PI) / 180;

    return { ...m, distMeters, angleRad, angleDeg };
  });

  const size = 340;
  const radius = size / 2 - 25; // padding for labels

  return (
    <div style={{
      background: PANEL, border: `1px solid ${LINE}`, borderRadius: 12,
      padding: 16, textAlign: "center", position: "relative",
      boxShadow: "0 8px 32px rgba(0,0,0,0.5)"
    }}>
      {/* Top Bar */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 6, color: LANTERN_BRIGHT, fontSize: 13, fontWeight: 700 }}>
          <Compass size={16} /> Radar de Proximité Tactique
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
          <button
            onClick={() => setMaxRangeMeters((r) => Math.max(20, r / 2))}
            style={{ background: "#332419", border: `1px solid ${LINE}`, color: SAND, borderRadius: 6, padding: "4px 8px", cursor: "pointer" }}
            title="Zoomer sur la proximité"
          >
            <ZoomIn size={14} />
          </button>
          <span style={{ fontSize: 11, color: SAND_DIM, fontFamily: "'IBM Plex Mono',monospace", minWidth: 45 }}>
            {maxRangeMeters >= 1000 ? `${maxRangeMeters / 1000}km` : `${maxRangeMeters}m`}
          </span>
          <button
            onClick={() => setMaxRangeMeters((r) => Math.min(5000, r * 2))}
            style={{ background: "#332419", border: `1px solid ${LINE}`, color: SAND, borderRadius: 6, padding: "4px 8px", cursor: "pointer" }}
            title="Dézoomer pour voir plus loin"
          >
            <ZoomOut size={14} />
          </button>
        </div>
      </div>

      {/* SVG Tactical Radar Screen */}
      <div style={{ position: "relative", width: size, height: size, margin: "0 auto" }}>
        <svg width={size} height={size} style={{ background: "#17100B", borderRadius: "50%", border: `2px solid ${LINE}` }}>
          {/* Concentric distance rings */}
          {[0.25, 0.5, 0.75, 1].map((ratio, i) => {
            const r = radius * ratio;
            const distLabel = Math.round(maxRangeMeters * ratio);
            return (
              <g key={i}>
                <circle
                  cx={size / 2} cy={size / 2} r={r}
                  fill="none" stroke="#4A3B2D" strokeDasharray="3, 3" strokeWidth="1"
                />
                <text
                  x={size / 2 + 4} y={size / 2 - r + 12}
                  fill="#7A6856" fontSize="9" fontFamily="'IBM Plex Mono',monospace"
                >
                  {distLabel}m
                </text>
              </g>
            );
          })}

          {/* Crosshair Axes */}
          <line x1={size / 2} y1={size / 2 - radius} x2={size / 2} y2={size / 2 + radius} stroke="#3A2D23" strokeWidth="1" />
          <line x1={size / 2 - radius} y1={size / 2} x2={size / 2 + radius} y2={size / 2} stroke="#3A2D23" strokeWidth="1" />

          {/* Cardinal Directions */}
          <text x={size / 2} y={size / 2 - radius + 15} textAnchor="middle" fill={LANTERN} fontSize="11" fontWeight="700">N</text>
          <text x={size / 2 + radius - 10} y={size / 2 + 4} textAnchor="middle" fill="#7A6856" fontSize="10">E</text>
          <text x={size / 2} y={size / 2 + radius - 5} textAnchor="middle" fill="#7A6856" fontSize="10">S</text>
          <text x={size / 2 - radius + 10} y={size / 2 + 4} textAnchor="middle" fill="#7A6856" fontSize="10">O</text>

          {/* Radar Sweep Effect */}
          <circle cx={size / 2} cy={size / 2} r={radius} fill="url(#radarGradient)" opacity="0.15" />

          <defs>
            <radialGradient id="radarGradient">
              <stop offset="0%" stopColor={LANTERN_BRIGHT} stopOpacity="0.8" />
              <stop offset="100%" stopColor="#17100B" stopOpacity="0" />
            </radialGradient>
          </defs>

          {/* Center Point: YOU */}
          <circle cx={size / 2} cy={size / 2} r="7" fill={LANTERN_BRIGHT} stroke="#1C1410" strokeWidth="2" />
          <circle cx={size / 2} cy={size / 2} r="14" fill="none" stroke={LANTERN} strokeWidth="1.5" opacity="0.6" />

          {/* Proximity Glow (<30m) */}
          <circle cx={size / 2} cy={size / 2} r="40" fill={LANTERN_BRIGHT} opacity="0.08" />
          <circle cx={size / 2} cy={size / 2} r="40" fill="none" stroke={LANTERN} strokeWidth="1" strokeDasharray="4 4" opacity="0.5" />
          <text x={size / 2} y={size / 2 + 50} textAnchor="middle" fill={LANTERN} fontSize="8" fontWeight="600" opacity="0.7">ZONE DE PROXIMITÉ (30m)</text>

          {/* Member Dots */}
          {relativeMembers.map((m) => {
            if (m.isYou) return null;

            const isImmediate = m.distMeters < 30;
            // If < 30m, we place them on the edge of the proximity ring to avoid overlap
            const visualDist = isImmediate ? 40 : Math.min(m.distMeters, maxRangeMeters);
            const normDist = isImmediate ? 40 : (visualDist / maxRangeMeters) * radius;

            const cx = size / 2 + normDist * Math.cos(m.angleRad);
            const cy = size / 2 + normDist * Math.sin(m.angleRad);

            return (
              <g key={m.id}>
                {/* Line to member */}
                {!isImmediate && <line x1={size / 2} y1={size / 2} x2={cx} y2={cy} stroke={m.color} strokeOpacity="0.25" strokeDasharray="2,2" />}
                {/* Member Dot */}
                <circle cx={cx} cy={cy} r="6" fill={m.color} stroke="#1C1410" strokeWidth="2" />
                {/* Member Label + Distance */}
                <text
                  x={cx} y={cy - 10} textAnchor="middle"
                  fill={isImmediate ? LANTERN_BRIGHT : SAND} fontSize="10" fontWeight="600"
                >
                  {m.name} ({m.distMeters}m)
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Action List: Last Meter Finder */}
      <div style={{ marginTop: 24, textAlign: "left", background: "#17100B", borderRadius: 10, padding: 12, border: `1px solid ${LINE}` }}>
        <div style={{ fontSize: 11, color: SAND_DIM, fontWeight: 700, marginBottom: 12, letterSpacing: "0.05em" }}>
          📡 DÉTECTION RAPPROCHÉE
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {relativeMembers.filter(m => !m.isYou).length === 0 && (
            <div style={{ fontSize: 12, color: SAND_FAINT, fontStyle: "italic" }}>Personne à proximité.</div>
          )}
          {relativeMembers.filter(m => !m.isYou).sort((a, b) => a.distMeters - b.distMeters).map((m) => {
            const isImmediate = m.distMeters < 30;
            const hasPinged = pingedUsers[m.id];
            
            return (
              <div key={m.id} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", background: PANEL, padding: "8px 12px", borderRadius: 8, border: `1px solid ${isImmediate ? LANTERN_BRIGHT + "55" : "transparent"}` }}>
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <div style={{ width: 10, height: 10, borderRadius: "50%", background: m.color }} />
                  <div>
                    <div style={{ fontSize: 13, fontWeight: 700, color: SAND }}>{m.name}</div>
                    <div style={{ fontSize: 11, color: isImmediate ? LANTERN_BRIGHT : SAND_FAINT }}>
                      {isImmediate ? "À proximité immédiate ! Cherchez-le !" : `À ${m.distMeters} mètres`}
                    </div>
                  </div>
                </div>
                
                <button
                  onClick={() => {
                    if (onPing) onPing(m.id);
                    setPingedUsers(prev => ({ ...prev, [m.id]: true }));
                    setTimeout(() => setPingedUsers(prev => ({ ...prev, [m.id]: false })), 3000);
                  }}
                  disabled={hasPinged}
                  style={{
                    background: hasPinged ? "#332419" : LANTERN,
                    color: hasPinged ? SAND_FAINT : "#1C1410",
                    border: "none", borderRadius: 6, padding: "6px 12px",
                    fontWeight: 700, fontSize: 11, cursor: hasPinged ? "default" : "pointer",
                    display: "flex", alignItems: "center", gap: 6,
                    transition: "all 0.2s"
                  }}
                >
                  {hasPinged ? "Ping Envoyé ✓" : "🔔 FAIRE VIBRER"}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
