import { useState } from "react";
import { haversineKm, bearingDeg } from "../hooks/useGeoLocation.js";
import GroupChat from "./GroupChat.jsx";

const COLORS = ["#6366F1", "#10B981", "#F59E0B", "#EF4444", "#8B5CF6", "#EC4899", "#14B8A6", "#F97316"];

function distLabel(m) {
  if (!m.lat) return { text: "Localisation en attente…", color: "var(--text-faint)" };
  return { text: "GPS en direct", color: "var(--success)" };
}

function distBetween(you, m) {
  if (!you?.lat || !m.lat) return null;
  const km = haversineKm(you.lat, you.lng, m.lat, m.lng);
  if (km < 0.1) return `${Math.round(km * 1000)}m`;
  return `${km.toFixed(2)}km`;
}

function Avatar({ name, color, size = 44, isYou }) {
  return (
    <div style={{
      width: size, height: size, borderRadius: "50%",
      background: color + "22", border: `2px solid ${color}`,
      display: "flex", alignItems: "center", justifyContent: "center",
      flexShrink: 0, position: "relative",
      fontSize: size * 0.38, fontWeight: 700, color: color
    }}>
      {(name || "?")[0].toUpperCase()}
      {isYou && (
        <div style={{
          position: "absolute", bottom: -2, right: -2,
          width: 12, height: 12, borderRadius: "50%",
          background: "var(--success)", border: "2px solid var(--bg)"
        }} />
      )}
    </div>
  );
}

function ActionBtn({ icon, label, onClick, primary, danger, accent }) {
  let bg = "rgba(255, 255, 255, 0.08)";
  let border = "rgba(255, 255, 255, 0.12)";
  let color = "#FFFFFF";

  if (primary) {
    bg = "linear-gradient(135deg, #6366F1, #8B5CF6)";
    border = "rgba(99, 102, 241, 0.5)";
  } else if (danger) {
    bg = "linear-gradient(135deg, #EF4444, #DC2626)";
    border = "rgba(239, 68, 68, 0.5)";
  } else if (accent) {
    bg = "linear-gradient(135deg, rgba(16, 185, 129, 0.25), rgba(5, 150, 105, 0.25))";
    border = "rgba(16, 185, 129, 0.4)";
    color = "#34D399";
  }

  return (
    <button
      onClick={onClick}
      style={{
        display: "flex", alignItems: "center", gap: 7,
        padding: "8px 14px", borderRadius: 14,
        background: bg, border: `1px solid ${border}`,
        color: color, fontWeight: 700, fontSize: 13,
        whiteSpace: "nowrap", cursor: "pointer",
        boxShadow: primary || danger ? "0 4px 14px rgba(0,0,0,0.3)" : "none",
        transition: "all 0.2s"
      }}
    >
      <span style={{ fontSize: 15 }}>{icon}</span>
      <span>{label}</span>
    </button>
  );
}

export default function MemberSheet({
  members, you, geoStatus, geoAccuracy, onPing, onRegroup, onInvite,
  meetingPoint, myUid, onSetMeetingPoint, onComputeOptimalPoint, onClearMeetingPoint, sessionId, onLeave,
  messages = [], onSendMessage, userName, userColor
}) {
  const [open, setOpen] = useState(true);
  const [activeTab, setActiveTab] = useState("members"); // "members" | "chat"
  const [pinging, setPinging] = useState({});

  const others = members.filter(m => !m.isYou);

  function handlePing(m) {
    setPinging(p => ({ ...p, [m.id]: true }));
    if (onPing) onPing(m.id);
    setTimeout(() => setPinging(p => ({ ...p, [m.id]: false })), 3000);
  }

  return (
    <div style={{
      position: "absolute", bottom: 0, left: 0, right: 0, zIndex: 700,
      maxHeight: open ? "58vh" : "58px",
      display: "flex", flexDirection: "column",
      background: "rgba(15, 18, 30, 0.94)",
      backdropFilter: "blur(24px)",
      borderTop: "1px solid rgba(255,255,255,0.15)",
      borderRadius: "24px 24px 0 0",
      boxShadow: "0 -10px 40px rgba(0,0,0,0.7), 0 0 25px rgba(99,102,241,0.15)",
      transition: "max-height 0.35s cubic-bezier(0.22, 1, 0.36, 1)",
      overflow: "hidden"
    }}>
      {/* Pill handle / Collapse header bar */}
      <div
        onClick={() => setOpen(o => !o)}
        style={{
          display: "flex", alignItems: "center", justifyContent: "space-between",
          padding: "10px 20px 8px", cursor: "pointer", userSelect: "none",
          flexShrink: 0
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <div style={{ width: 32, height: 4, background: "rgba(255,255,255,0.3)", borderRadius: 99 }} />
          
          {/* Tab buttons in header */}
          <div style={{ display: "flex", background: "rgba(0,0,0,0.4)", padding: 3, borderRadius: 12, border: "1px solid rgba(255,255,255,0.1)" }} onClick={e => e.stopPropagation()}>
            <button
              onClick={() => { setActiveTab("members"); if (!open) setOpen(true); }}
              style={{
                padding: "4px 12px", fontSize: 12, fontWeight: 800, border: "none", borderRadius: 9, cursor: "pointer",
                background: activeTab === "members" ? "linear-gradient(135deg, #6366F1, #8B5CF6)" : "transparent",
                color: activeTab === "members" ? "#FFFFFF" : "rgba(255,255,255,0.6)",
                transition: "all 0.2s"
              }}
            >
              👥 Membres ({members.length})
            </button>
            <button
              onClick={() => { setActiveTab("chat"); if (!open) setOpen(true); }}
              style={{
                padding: "4px 12px", fontSize: 12, fontWeight: 800, border: "none", borderRadius: 9, cursor: "pointer",
                background: activeTab === "chat" ? "linear-gradient(135deg, #6366F1, #8B5CF6)" : "transparent",
                color: activeTab === "chat" ? "#FFFFFF" : "rgba(255,255,255,0.6)",
                display: "flex", alignItems: "center", gap: 5,
                transition: "all 0.2s"
              }}
            >
              <span>💬 Chat</span>
              {messages.length > 0 && (
                <span style={{ fontSize: 10, background: "rgba(255,255,255,0.25)", padding: "1px 6px", borderRadius: 8 }}>
                  {messages.length}
                </span>
              )}
            </button>
          </div>

          {meetingPoint && activeTab === "members" && (
            <span style={{ fontSize: 11, background: "rgba(16,185,129,0.25)", color: "#10B981", padding: "2px 8px", borderRadius: 10, fontWeight: 700 }}>
              📍 RDV
            </span>
          )}
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          {/* GPS indicator */}
          <div style={{
            display: "flex", alignItems: "center", gap: 6,
            padding: "4px 10px", borderRadius: 20,
            background: geoStatus === "live" ? "rgba(16,185,129,0.15)" : "rgba(99,102,241,0.15)",
            border: `1px solid ${geoStatus === "live" ? "rgba(16,185,129,0.3)" : "rgba(99,102,241,0.3)"}`,
          }}>
            <div style={{
              width: 7, height: 7, borderRadius: "50%",
              background: geoStatus === "live" ? "var(--success)" : "var(--accent2)",
              boxShadow: geoStatus === "live" ? "0 0 8px var(--success)" : "none"
            }} />
            <span style={{ fontSize: 11, fontWeight: 600, color: geoStatus === "live" ? "var(--success)" : "var(--accent2)" }}>
              {geoStatus === "live" ? `GPS ±${geoAccuracy}m` : "GPS…"}
            </span>
          </div>

          <span style={{ color: "rgba(255,255,255,0.6)", fontSize: 12, fontWeight: 800, padding: "2px 6px" }}>
            {open ? "▼" : "▲"}
          </span>
        </div>
      </div>

      {open && activeTab === "chat" && (
        <div style={{ flex: 1, minHeight: 0, display: "flex", flexDirection: "column" }}>
          <GroupChat
            sessionId={sessionId}
            myUid={myUid}
            myName={userName}
            myColor={userColor}
            members={members}
            messages={messages}
            onSendMessage={onSendMessage}
          />
        </div>
      )}

      {open && activeTab === "members" && (
        <div style={{ flex: 1, overflowY: "auto", display: "flex", flexDirection: "column", paddingBottom: 16 }}>
          {/* Action bar */}
          <div style={{ display: "flex", gap: 10, padding: "6px 20px 14px", overflowX: "auto", flexShrink: 0 }}>
            <ActionBtn icon="📋" label="Inviter" onClick={onInvite} primary />
            <ActionBtn icon="📍" label="+ Proposer RDV" onClick={onSetMeetingPoint} accent />
            <ActionBtn icon="⚡" label="RDV Central" onClick={onComputeOptimalPoint} accent />
            <ActionBtn icon="🚨" label="REGROUP" onClick={onRegroup} danger />
            <ActionBtn icon="🚪" label="Quitter" onClick={onLeave} />
          </div>

          {/* 📍 Active Group RDV Status Card */}
          <div style={{ margin: "0 20px 14px", flexShrink: 0 }}>
            {meetingPoint ? (
              <div style={{
                padding: "12px 14px", borderRadius: 16,
                background: "linear-gradient(135deg, rgba(99,102,241,0.2), rgba(139,92,246,0.15))",
                border: "1px solid rgba(99,102,241,0.4)",
                display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10
              }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 10, fontWeight: 800, color: "#A5B4FC", textTransform: "uppercase", letterSpacing: "0.04em", marginBottom: 2 }}>
                    📍 Point de RDV du Groupe
                  </div>
                  <div style={{ fontWeight: 800, fontSize: 14, color: "white", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {meetingPoint.name || "Point de rassemblement"}
                  </div>
                  <div style={{ fontSize: 11, color: "rgba(255,255,255,0.5)", marginTop: 2 }}>
                    Défini par {meetingPoint.setBy || "un membre"}
                  </div>
                </div>

                {onClearMeetingPoint && (
                  <button
                    onClick={onClearMeetingPoint}
                    title="Retirer ce point de RDV"
                    style={{
                      padding: "6px 12px", borderRadius: 10, fontSize: 11, fontWeight: 700, border: "none", cursor: "pointer",
                      background: "rgba(239,68,68,0.2)", color: "#EF4444", flexShrink: 0,
                      transition: "all 0.15s"
                    }}
                  >
                    Retirer ✕
                  </button>
                )}
              </div>
            ) : (
              <div
                onClick={onSetMeetingPoint}
                style={{
                  padding: "10px 14px", borderRadius: 14,
                  background: "rgba(255,255,255,0.04)",
                  border: "1px dashed rgba(255,255,255,0.15)",
                  display: "flex", alignItems: "center", justifyContent: "space-between",
                  cursor: "pointer"
                }}
              >
                <div style={{ fontSize: 12, color: "rgba(255,255,255,0.5)", fontWeight: 600 }}>
                  📍 Aucun RDV défini pour le groupe
                </div>
                <span style={{ fontSize: 11, color: "#A5B4FC", fontWeight: 700 }}>
                  + Définir
                </span>
              </div>
            )}
          </div>

          {/* Members list */}
          <div style={{ padding: "0 20px" }}>
            <div style={{ fontSize: 11, fontWeight: 800, color: "rgba(255,255,255,0.4)", textTransform: "uppercase", letterSpacing: "0.04em", marginBottom: 6 }}>
              👥 Membres ({members.length})
            </div>
            {members.map((m) => {
              const dist = distBetween(you, m);
              const isPinging = pinging[m.id];
              return (
                <div key={m.id} style={{
                  display: "flex", alignItems: "center", gap: 12,
                  padding: "8px 0",
                  borderBottom: "1px solid rgba(255,255,255,0.06)",
                }}>
                  <Avatar name={m.name} color={m.color} isYou={m.isYou} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{
                      fontWeight: 600, fontSize: 14, color: "white",
                      display: "flex", alignItems: "center", gap: 6
                    }}>
                      {m.name}
                      {m.isYou && <span style={{ fontSize: 10, color: "rgba(255,255,255,0.4)", fontWeight: 400 }}>(vous)</span>}
                    </div>
                    <div style={{ fontSize: 11, color: "rgba(255,255,255,0.5)", marginTop: 1 }}>
                      {m.isYou
                        ? (geoStatus === "live" ? `GPS en direct · ±${geoAccuracy}m` : "Obtention GPS…")
                        : (dist ? `À ${dist}` : "Position en attente…")}
                    </div>
                  </div>
                  {!m.isYou && (
                    <button
                      onClick={() => handlePing(m)}
                      disabled={isPinging}
                      style={{
                        padding: "5px 12px", borderRadius: 20,
                        background: isPinging ? "rgba(255,255,255,0.1)" : "rgba(99,102,241,0.2)",
                        border: `1px solid ${isPinging ? "rgba(255,255,255,0.1)" : "rgba(99,102,241,0.5)"}`,
                        color: isPinging ? "rgba(255,255,255,0.4)" : "#A5B4FC",
                        fontSize: 11, fontWeight: 600, flexShrink: 0,
                        transition: "all 0.2s"
                      }}
                    >
                      {isPinging ? "Envoyé ✓" : "🔔 Ping"}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
