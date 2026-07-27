import React, { useState } from "react";
import { haversineKm, bearingDeg } from "./useGeoLocation.js";
import { Compass, ZoomIn, ZoomOut } from "lucide-react";

const PANEL = "#271C16";
const LINE = "#4A3B2D";
const SAND = "#EDE1CC";
const SAND_DIM = "#A69783";
const LANTERN = "#D9A441";
const LANTERN_BRIGHT = "#EFC26B";

export default function TacticalRadar({ members }) {
  const [maxRangeMeters, setMaxRangeMeters] = useState(100); // 100m default zoom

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

          {/* Member Dots */}
          {relativeMembers.map((m) => {
            if (m.isYou) return null;

            // Normalize distance to radius
            const clampedDist = Math.min(m.distMeters, maxRangeMeters);
            const normDist = (clampedDist / maxRangeMeters) * radius;

            const cx = size / 2 + normDist * Math.cos(m.angleRad);
            const cy = size / 2 + normDist * Math.sin(m.angleRad);

            return (
              <g key={m.id}>
                {/* Line to member */}
                <line x1={size / 2} y1={size / 2} x2={cx} y2={cy} stroke={m.color} strokeOpacity="0.25" strokeDasharray="2,2" />
                {/* Member Dot */}
                <circle cx={cx} cy={cy} r="6" fill={m.color} stroke="#1C1410" strokeWidth="2" />
                {/* Member Label + Distance */}
                <text
                  x={cx} y={cy - 10} textAnchor="middle"
                  fill={SAND} fontSize="10" fontWeight="600"
                >
                  {m.name} ({m.distMeters}m)
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      <div style={{ marginTop: 10, fontSize: 11, color: SAND_DIM }}>
        Positionnez-vous au centre. Le radar indique la direction exacte et la distance en mètres de vos amis.
      </div>
    </div>
  );
}
