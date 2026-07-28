import React, { useState, useEffect, useRef } from "react";
import { Users, Navigation, RadioTower, Compass, MapPin, Bell, Wifi, WifiOff, LocateFixed, LocateOff, QrCode, AlertTriangle } from "lucide-react";
import { db, auth, signInAnonymously, onAuthStateChanged, doc, setDoc, onSnapshot, collection, serverTimestamp } from "./firebase.js";
import { useGeoLocation, xyToLatLng, haversineKm, bearingDeg } from "./useGeoLocation.js";
import RealMap from "./RealMap.jsx";
import TacticalRadar from "./TacticalRadar.jsx";
import RegroupBanner from "./RegroupBanner.jsx";
import QRModal from "./QRModal.jsx";

// ── palette ──────────────────────────────────────────────────────────────────
const BG = "#1C1410"; const PANEL = "#271C16"; const PANEL2 = "#332419";
const LINE = "#4A3B2D"; const SAND = "#EDE1CC"; const SAND_DIM = "#A69783";
const SAND_FAINT = "#6B5D4F"; const SKY_BRIGHT = "#8FC1DA";
const LANTERN = "#D9A441"; const LANTERN_BRIGHT = "#EFC26B";
const RUST = "#C1613A"; const GREEN = "#7FB3A3";

const BOT_IDS = ["bot-youssef", "bot-salma", "bot-amine", "bot-yasmine"];

const LANDMARKS = [
  { id: "oudayas",  name: "Kasbah des Oudayas", note: "Fortified 12th-century kasbah above the river mouth", x: 37, y: 31 },
  { id: "hassan",   name: "Tour Hassan",         note: "Rabat's unfinished 12th-century minaret — hard to miss", x: 69, y: 51 },
  { id: "chellah",  name: "Chellah",             note: "Walled Roman-then-Merinid necropolis just outside the medina", x: 80, y: 89 },
  { id: "consuls",  name: "Rue des Consuls",     note: "The medina's historic main street — easiest spot to meet", x: 49, y: 50 },
];

function dist(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }

function useInjectFonts() {
  useEffect(() => {
    if (document.getElementById("rifqa-fonts")) return;
    const l = document.createElement("link");
    l.id = "rifqa-fonts"; l.rel = "stylesheet";
    l.href = "https://fonts.googleapis.com/css2?family=Cinzel:wght@500;700&family=Inter:wght@400;500;600;700&family=IBM+Plex+Mono:wght@400;500&display=swap";
    document.head.appendChild(l);
  }, []);
}

// ── Simulated wander fallback (used when GPS unavailable) ────────────────────
function simulatedXY(t) {
  return { x: parseFloat((45 + Math.sin(t * 0.4) * 4).toFixed(2)), y: parseFloat((48 + Math.cos(t * 0.35) * 4).toFixed(2)) };
}

function playPingSound() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.type = "sine";
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(1760, ctx.currentTime + 0.1);
    gain.gain.setValueAtTime(1, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.5);
    osc.start(ctx.currentTime);
    osc.stop(ctx.currentTime + 0.5);
  } catch (e) { console.error("Audio", e); }
  if (navigator.vibrate) navigator.vibrate([100, 50, 100, 50, 200]);
}

export default function Rifqa({ sessionId = "demo-session", userName = "You" }) {
  useInjectFonts();
  const [mode, setMode] = useState("gps");
  const [viewType, setViewType] = useState("map"); // "map" | "radar"
  const [suggestion, setSuggestion] = useState(null);
  const [fbStatus, setFbStatus] = useState("connecting");
  const [fbMsg, setFbMsg] = useState("Connexion…");
  const [members, setMembers] = useState([]);
  const [regroupAlert, setRegroupAlert] = useState(null);
  const [pingAlert, setPingAlert] = useState(null);
  const [showQR, setShowQR] = useState(false);
  const tickRef = useRef(0);
  const myUid = useRef(null);
  const geo = useGeoLocation(); // real GPS

  // ── Auth ──────────────────────────────────────────────────────────────────
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      if (!user) return;
      myUid.current = user.uid;
      setFbStatus("online");
      setFbMsg("Firebase connecté · " + user.uid.substring(0, 6) + "…");
    });
    signInAnonymously(auth).catch((e) => { setFbStatus("error"); setFbMsg("Erreur: " + e.code); });
    return unsub;
  }, []);

  // ── Clean up old bots from Firestore on mount ───────────────────────────
  useEffect(() => {
    BOT_IDS.forEach((id) => {
      setDoc(doc(db, "sessions", sessionId, "members", id), { online: false }, { merge: true }).catch(() => {});
    });
  }, [sessionId]);

  // ── Write MY position every 3 s ──────────────────────────────────────────
  useEffect(() => {
    if (fbStatus !== "online") return;
    const interval = setInterval(() => {
      const uid = myUid.current; if (!uid) return;
      tickRef.current += 1;
      const t = tickRef.current;
      setDoc(doc(db, "sessions", sessionId, "members", uid), {
        uid, name: userName, isBot: false, color: "#EFC26B",
        x: parseFloat((45 + Math.sin(t * 0.4) * 4).toFixed(2)),
        y: parseFloat((48 + Math.cos(t * 0.35) * 4).toFixed(2)),
        lat: geo.lat, lng: geo.lng, accuracy: geo.accuracy,
        gpsLive: geo.status === "live",
        online: true, updatedAt: serverTimestamp(),
      }, { merge: true }).catch(console.error);
    }, 3000);

    return () => {
      clearInterval(interval);
      if (myUid.current) setDoc(doc(db, "sessions", sessionId, "members", myUid.current), { online: false }, { merge: true }).catch(() => {});
    };
  }, [fbStatus, geo, sessionId, userName]);

  // ── Listen to all members ─────────────────────────────────────────────────
  useEffect(() => {
    const unsub = onSnapshot(
      collection(db, "sessions", sessionId, "members"),
      (snap) => setMembers(snap.docs.map((d) => ({ ...d.data(), id: d.id, isYou: d.id === myUid.current })).filter((m) => m.online !== false)),
      (err) => { setFbStatus("error"); setFbMsg("Firestore: " + err.code); }
    );
    return unsub;
  }, [sessionId]);

  // ── Regroup alert listener ─────────────────────────────────────────────
  useEffect(() => {
    const alertRef = doc(db, "sessions", sessionId, "meta", "regroup");
    const unsub = onSnapshot(alertRef, (snap) => {
      if (!snap.exists()) return;
      const data = snap.data();
      if (data.active && data.triggeredBy !== myUid.current) {
        setRegroupAlert(data);
      }
    });
    return unsub;
  }, [sessionId]);

  // ── Ping alert listener ──────────────────────────────────────────────
  useEffect(() => {
    const pingRef = doc(db, "sessions", sessionId, "meta", "ping");
    const unsub = onSnapshot(pingRef, (snap) => {
      if (!snap.exists()) return;
      const data = snap.data();
      if (data.to === myUid.current && Date.now() - data.ts < 5000) {
        playPingSound();
        setPingAlert(data.from);
        setTimeout(() => setPingAlert(null), 4000);
      }
    });
    return unsub;
  }, [sessionId]);

  function triggerRegroup() {
    const alertRef = doc(db, "sessions", sessionId, "meta", "regroup");
    setDoc(alertRef, {
      active: true, triggeredBy: myUid.current,
      triggeredByName: userName, triggeredAt: serverTimestamp(),
    }).then(() => setTimeout(() => setDoc(alertRef, { active: false }, { merge: true }), 6000));
  }

  function sendPing(targetUid) {
    setDoc(doc(db, "sessions", sessionId, "meta", "ping"), {
      to: targetUid, from: userName, ts: Date.now()
    }).catch(console.error);
  }

  // ── Proximity helpers (medina mode with real GPS) ─────────────────────────
  function getMedinaData(m) {
    if (geo.status === "live" && geo.lat != null) {
      // Compute real bearing + distance from real "You" to bot's lat/lng approximation
      const botLatLng = xyToLatLng(m.x ?? 50, m.y ?? 50);
      const km = haversineKm(geo.lat, geo.lng, botLatLng.lat, botLatLng.lng);
      const maxKm = 0.8; // ~800m = edge of radar
      const distance = Math.min(0.95, km / maxKm);
      const angle = bearingDeg(geo.lat, geo.lng, botLatLng.lat, botLatLng.lng);
      return { distance, angle };
    }
    return { distance: m.distance ?? 0.5, angle: m.angle ?? 90 };
  }

  function proximityLabel(d) {
    if (d < 0.25) return { text: "< 200m · très proche", color: GREEN };
    if (d < 0.55) return { text: "200–450m · même quartier", color: SKY_BRIGHT };
    if (d < 0.80) return { text: "450–640m · même bloc", color: LANTERN_BRIGHT };
    return { text: "> 640m · signal faible", color: RUST };
  }

  function suggestMeetingPoint() {
    if (!members.length) return;
    const cx = members.reduce((s, m) => s + (m.x ?? 50), 0) / members.length;
    const cy = members.reduce((s, m) => s + (m.y ?? 50), 0) / members.length;
    let best = LANDMARKS[0], bestD = Infinity;
    LANDMARKS.forEach((l) => { const d = dist({ x: cx, y: cy }, l); if (d < bestD) { bestD = d; best = l; } });
    setSuggestion(best);
  }

  const isMedina = mode === "medina";
  const accentBright = isMedina ? LANTERN_BRIGHT : SKY_BRIGHT;
  const StatusIcon = fbStatus === "online" ? Wifi : WifiOff;
  const statusColor = fbStatus === "online" ? GREEN : fbStatus === "error" ? RUST : SAND_DIM;
  const GpsIcon = geo.status === "live" ? LocateFixed : LocateOff;
  const gpsColor = geo.status === "live" ? GREEN : geo.status === "waiting" ? LANTERN_BRIGHT : RUST;

  return (
    <div style={{ background: BG, color: SAND, minHeight: "100vh", fontFamily: "'Inter', sans-serif" }}>
      {regroupAlert && <RegroupBanner triggerName={regroupAlert.triggeredByName} onClose={() => setRegroupAlert(null)} />}
      
      {/* Ping Toast */}
      {pingAlert && (
        <div style={{
          position: "fixed", top: 20, left: "50%", transform: "translateX(-50%)", zIndex: 9999,
          background: LANTERN, color: "#1C1410", padding: "12px 24px", borderRadius: 99,
          fontWeight: 700, fontSize: 14, boxShadow: "0 8px 32px rgba(217,164,65,0.4)",
          display: "flex", alignItems: "center", gap: 10, animation: "bounce 0.4s ease-out"
        }}>
          <Bell size={18} /> {pingAlert} vous cherche !
        </div>
      )}

      {showQR && <QRModal sessionId={sessionId} onClose={() => setShowQR(false)} />}

      {/* Header */}
      <div style={{ padding: "28px 22px" }}>
      <style>{`@keyframes pulse{0%,100%{opacity:1}50%{opacity:.3}} button:hover{filter:brightness(1.12)}`}</style>
      <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", flexWrap: "wrap", gap: 14, marginBottom: 22 }}>
        <div>
          <div style={{ display: "flex", alignItems: "baseline", gap: 10 }}>
            <span style={{ fontFamily: "'Cinzel', serif", fontWeight: 700, fontSize: 26, letterSpacing: "0.04em" }}>RIFQA</span>
            <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: 10.5, color: SAND_FAINT, letterSpacing: "0.08em" }}>رفقاء · COMPANIONS</span>
          </div>
          <div style={{ fontSize: 12.5, color: SAND_DIM, marginTop: 4 }}>A group that never loses each other — even where GPS can't follow.</div>

          {/* Status badges */}
          <div style={{ display: "flex", gap: 8, marginTop: 8, flexWrap: "wrap" }}>
            <div style={{ display: "inline-flex", alignItems: "center", gap: 6, background: PANEL2, border: `1px solid ${statusColor}44`, borderRadius: 999, padding: "4px 10px" }}>
              <StatusIcon size={11} color={statusColor} />
              <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: 10, color: statusColor }}>{fbMsg}</span>
            </div>
            <div style={{ display: "inline-flex", alignItems: "center", gap: 6, background: PANEL2, border: `1px solid ${gpsColor}44`, borderRadius: 999, padding: "4px 10px" }}>
              <GpsIcon size={11} color={gpsColor} />
              <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: 10, color: gpsColor }}>
                {geo.status === "live" ? `GPS live · ±${geo.accuracy}m` : geo.status === "waiting" ? "GPS en attente…" : geo.status === "denied" ? "GPS refusé" : "GPS indisponible · simulation"}
              </span>
            </div>
          </div>
        </div>

        {/* Mode toggle + action buttons */}
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button onClick={() => { setMode((m) => m === "gps" ? "medina" : "gps"); setSuggestion(null); }}
            style={{ display: "flex", alignItems: "center", gap: 8, background: PANEL2, border: `1px solid ${accentBright}55`, borderRadius: 999, padding: "8px 16px", cursor: "pointer", fontFamily: "'IBM Plex Mono', monospace", fontSize: 11.5, color: accentBright, letterSpacing: "0.04em" }}>
            {isMedina ? <RadioTower size={14} /> : <Navigation size={14} />}
            {isMedina ? "MEDINA" : "GPS"}
            <span style={{ color: SAND_FAINT }}>→ {isMedina ? "quitter" : "entrer"}</span>
          </button>
          <button onClick={() => setShowQR(true)}
            style={{ display: "flex", alignItems: "center", gap: 6, background: PANEL2, border: `1px solid ${LINE}`, borderRadius: 999, padding: "8px 14px", cursor: "pointer", fontSize: 11.5, color: SAND_DIM }}>
            <QrCode size={14} /> Inviter
          </button>
          <button onClick={triggerRegroup}
            style={{ display: "flex", alignItems: "center", gap: 6, background: "#C1613A", border: "none", borderRadius: 999, padding: "8px 14px", cursor: "pointer", fontSize: 11.5, color: "#fff", fontWeight: 700 }}>
            <AlertTriangle size={14} /> REGROUP !
          </button>
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1.55fr 1fr", gap: 18 }}>
        {/* Map / Radar Container */}
        <div style={{ background: PANEL, border: `1px solid ${LINE}`, borderRadius: 14, padding: 18, minHeight: 380 }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 12, flexWrap: "wrap", gap: 8 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              {viewType === "radar" ? <Compass size={15} color={accentBright} /> : <MapPin size={15} color={accentBright} />}
              <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: 11, color: SAND_DIM, letterSpacing: "0.06em" }}>
                {viewType === "radar" ? "RADAR DE PROXIMITÉ (TACTIQUE)" : "CARTE SATELLITE (TEMPS RÉEL)"}
              </span>
              {fbStatus === "online" && <span style={{ width: 7, height: 7, borderRadius: "50%", background: GREEN, animation: "pulse 1.8s infinite", flexShrink: 0 }} />}
            </div>

            {/* View Switcher Tabs */}
            <div style={{ display: "flex", background: PANEL2, borderRadius: 8, padding: 3, border: `1px solid ${LINE}` }}>
              <button
                onClick={() => setViewType("map")}
                style={{
                  background: viewType === "map" ? LANTERN : "transparent",
                  color: viewType === "map" ? "#1C1410" : SAND_DIM,
                  border: "none", borderRadius: 6, padding: "4px 10px", fontSize: 11,
                  fontWeight: 700, cursor: "pointer", display: "flex", alignItems: "center", gap: 4
                }}
              >
                🛰️ Carte
              </button>
              <button
                onClick={() => setViewType("radar")}
                style={{
                  background: viewType === "radar" ? LANTERN : "transparent",
                  color: viewType === "radar" ? "#1C1410" : SAND_DIM,
                  border: "none", borderRadius: 6, padding: "4px 10px", fontSize: 11,
                  fontWeight: 700, cursor: "pointer", display: "flex", alignItems: "center", gap: 4
                }}
              >
                📡 Radar 360°
              </button>
            </div>
          </div>

          {/* Main Map or Tactical Radar view */}
          {viewType === "map" ? (
            <RealMap members={members} suggestion={suggestion} />
          ) : (
            <TacticalRadar members={members} onPing={sendPing} />
          )}

          <div style={{ marginTop: 8, fontSize: 11, color: SAND_FAINT, fontStyle: "italic", borderTop: `1px solid ${LINE}`, paddingTop: 10 }}>
            {isMedina
              ? geo.status === "live"
                ? "Distances calculées depuis votre position GPS réelle — les cercles représentent 200m, 450m et 640m."
                : "Proximité Bluetooth relative simulée — GPS non disponible ici (normale en médina)."
              : `Positions live depuis Firestore — ${members.length} membre(s) en ligne.`}
          </div>
        </div>

        {/* Sidebar */}
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <div style={{ background: PANEL, border: `1px solid ${LINE}`, borderRadius: 14, padding: 16 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 12 }}>
              <Users size={14} color={SAND_DIM} />
              <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: 11, color: SAND_DIM, letterSpacing: "0.06em" }}>GROUPE · {members.length} EN LIGNE</span>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {members.map((m) => {
                const { distance } = getMedinaData(m);
                const label = m.isYou
                  ? { text: geo.status === "live" ? "vous · GPS live" : "vous · simulation", color: geo.status === "live" ? GREEN : SAND_DIM }
                  : isMedina ? proximityLabel(distance)
                  : { text: "GPS live", color: SKY_BRIGHT };
                return (
                  <div key={m.id} style={{ display: "flex", alignItems: "center", gap: 10 }}>
                    <div style={{ width: 32, height: 32, borderRadius: "50%", background: m.color, color: BG, display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 700, fontSize: 13, flexShrink: 0, boxShadow: `0 0 0 2px ${m.color}33` }}>
                      {(m.name || "?")[0].toUpperCase()}
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 13, fontWeight: 600, color: SAND }}>{m.name}</div>
                      <div style={{ fontSize: 11, color: label.color, fontFamily: "'IBM Plex Mono', monospace" }}>{label.text}</div>
                    </div>
                    <div style={{ width: 7, height: 7, borderRadius: "50%", background: GREEN, animation: "pulse 2s infinite", flexShrink: 0 }} />
                  </div>
                );
              })}
            </div>
          </div>

          <div style={{ background: PANEL, border: `1px solid ${LINE}`, borderRadius: 14, padding: 16, flex: 1 }}>
            <button onClick={suggestMeetingPoint}
              style={{ width: "100%", background: LANTERN, color: "#241708", border: "none", borderRadius: 10, padding: "11px 14px", fontWeight: 700, fontSize: 13, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: 8, boxShadow: `0 4px 18px ${LANTERN}44`, transition: "filter .15s" }}>
              <Bell size={15} /> Suggest a meeting point
            </button>
            {suggestion ? (
              <div style={{ marginTop: 14 }}>
                <div style={{ fontFamily: "'Cinzel', serif", fontWeight: 700, fontSize: 16, color: LANTERN_BRIGHT }}>{suggestion.name}</div>
                <div style={{ fontSize: 12.5, color: SAND_DIM, marginTop: 6, lineHeight: 1.55 }}>{suggestion.note}</div>
                <div style={{ fontSize: 10.5, color: SAND_FAINT, marginTop: 10, fontStyle: "italic" }}>Landmark closest to the group's center — a place everyone can find without a GPS pin.</div>
              </div>
            ) : (
              <div style={{ marginTop: 14, fontSize: 12, color: SAND_FAINT, lineHeight: 1.55 }}>When the group needs to regroup, this recommends a real, findable landmark — the way people already navigate a medina.</div>
            )}
          </div>
          </div>
        </div>
      </div>
    </div>
  );
}
