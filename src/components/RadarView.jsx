import { useState } from "react";
import { haversineKm, bearingDeg } from "../hooks/useGeoLocation.js";

export default function RadarView({ members }) {
  const [maxRangeMeters, setMaxRangeMeters] = useState(100);

  const you = members.find((m) => m.isYou);
  const youLat = you?.lat ?? 34.0252;
  const youLng = you?.lng ?? -6.8340;

  const relativeMembers = members.map((m) => {
    if (m.isYou) return { ...m, distMeters: 0, angleRad: 0 };
    const mLat = m.lat ?? youLat;
    const mLng = m.lng ?? youLng;
    const km = haversineKm(youLat, youLng, mLat, mLng);
    const distMeters = Math.round(km * 1000);
    const angleDeg = bearingDeg(youLat, youLng, mLat, mLng);
    const angleRad = ((angleDeg - 90) * Math.PI) / 180;
    return { ...m, distMeters, angleRad, angleDeg };
  });

  const size = 320;
  const radius = size / 2 - 20;

  return (
    <div style={{
      width: "100%", height: "100%", background: "var(--bg)",
      display: "flex", flexDirection: "column", alignItems: "center",
      justifyContent: "center", paddingTop: 60, paddingBottom: 120
    }}>
      <div style={{
        display: "flex", alignItems: "center", justifyContent: "space-between",
        width: size, marginBottom: 16
      }}>
        <div style={{ fontSize: 14, fontWeight: 700, color: "var(--accent2)" }}>Radar 360°</div>
        <div style={{ display: "flex", alignItems: "center", gap: 8, background: "var(--surface)", borderRadius: 12, border: "1px solid var(--border)" }}>
          <button onClick={() => setMaxRangeMeters(r => Math.max(20, r / 2))} style={{ padding: "6px 12px", background: "transparent", color: "var(--text)", fontWeight: 700 }}>-</button>
          <span style={{ fontSize: 11, color: "var(--text-dim)", fontFamily: "monospace" }}>{maxRangeMeters}m</span>
          <button onClick={() => setMaxRangeMeters(r => Math.min(5000, r * 2))} style={{ padding: "6px 12px", background: "transparent", color: "var(--text)", fontWeight: 700 }}>+</button>
        </div>
      </div>

      <div style={{ position: "relative", width: "100%", maxWidth: 360, aspectRatio: "1/1" }}>
        <svg viewBox={`0 0 ${size} ${size}`} style={{ width: "100%", height: "100%", background: "var(--surface)", borderRadius: "50%", border: "2px solid var(--border2)", boxShadow: "0 10px 40px rgba(0,0,0,0.5)" }}>
          {/* Rings */}
          {[0.33, 0.66, 1].map((ratio, i) => {
            const r = radius * ratio;
            return (
              <g key={i}>
                <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--border)" strokeDasharray="4 4" />
                <text x={size / 2 + 4} y={size / 2 - r + 12} fill="var(--text-faint)" fontSize="9" fontFamily="monospace">
                  {Math.round(maxRangeMeters * ratio)}m
                </text>
              </g>
            );
          })}

          {/* Axes */}
          <line x1={size / 2} y1={size / 2 - radius} x2={size / 2} y2={size / 2 + radius} stroke="var(--border)" />
          <line x1={size / 2 - radius} y1={size / 2} x2={size / 2 + radius} y2={size / 2} stroke="var(--border)" />
          
          <text x={size / 2} y={size / 2 - radius + 14} textAnchor="middle" fill="var(--accent2)" fontSize="10" fontWeight="700">N</text>

          {/* Sweep */}
          <circle cx={size / 2} cy={size / 2} r={radius} fill="url(#sweep)" opacity="0.1" />
          <defs>
            <radialGradient id="sweep">
              <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.8" />
              <stop offset="100%" stopColor="transparent" stopOpacity="0" />
            </radialGradient>
          </defs>

          {/* Immediate zone */}
          <circle cx={size / 2} cy={size / 2} r="35" fill="var(--warning)" opacity="0.05" />
          <circle cx={size / 2} cy={size / 2} r="35" fill="none" stroke="var(--warning)" strokeDasharray="3 3" opacity="0.3" />

          {/* You */}
          <circle cx={size / 2} cy={size / 2} r="6" fill="var(--success)" stroke="var(--bg)" strokeWidth="2" />
          <circle cx={size / 2} cy={size / 2} r="14" fill="none" stroke="var(--success)" opacity="0.5" />

          {/* Members */}
          {relativeMembers.map(m => {
            if (m.isYou) return null;
            const isImmediate = m.distMeters < 30;
            const visualDist = isImmediate ? 35 : Math.min(m.distMeters, maxRangeMeters);
            const normDist = isImmediate ? 35 : (visualDist / maxRangeMeters) * radius;

            const cx = size / 2 + normDist * Math.cos(m.angleRad);
            const cy = size / 2 + normDist * Math.sin(m.angleRad);

            return (
              <g key={m.id}>
                {!isImmediate && <line x1={size / 2} y1={size / 2} x2={cx} y2={cy} stroke={m.color} opacity="0.2" strokeDasharray="2 2" />}
                <circle cx={cx} cy={cy} r="5" fill={m.color} stroke="var(--bg)" strokeWidth="2" />
                <text x={cx} y={cy - 8} textAnchor="middle" fill={isImmediate ? "var(--warning)" : "var(--text)"} fontSize="10" fontWeight="600">
                  {m.name}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
      <div style={{ marginTop: 24, fontSize: 12, color: "var(--text-dim)", textAlign: "center", maxWidth: 280, lineHeight: 1.5 }}>
        La zone centrale jaune indique une proximité immédiate ({'< 30m'}). Servez-vous du ping sonore pour les trouver.
      </div>
    </div>
  );
}
