import { useState, lazy, Suspense } from "react";
import { haversineKm } from "../lib/geo.js";
import { lastSeenLabel } from "../lib/presence.js";
// The chat is only downloaded the first time its tab is opened
const GroupChat = lazy(() => import("./GroupChat.jsx"));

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
  let bg = "var(--surface2)";
  let border = "var(--border)";
  let color = "var(--text)";

  if (primary) {
    bg = "linear-gradient(135deg, #6366F1, #8B5CF6)";
    border = "rgba(99, 102, 241, 0.5)";
    color = "#FFFFFF";
  } else if (danger) {
    bg = "linear-gradient(135deg, #EF4444, #DC2626)";
    border = "rgba(239, 68, 68, 0.5)";
    color = "#FFFFFF";
  } else if (accent) {
    bg = "linear-gradient(135deg, rgba(16, 185, 129, 0.2), rgba(5, 150, 105, 0.2))";
    border = "rgba(16, 185, 129, 0.4)";
    color = "#059669";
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
        boxShadow: primary || danger ? "0 4px 14px rgba(0,0,0,0.2)" : "none",
        transition: "all 0.2s"
      }}
    >
      {icon}
      <span>{label}</span>
    </button>
  );
}

export default function MemberSheet({
  members, you, geoStatus, geoAccuracy, onPing, onRegroup, onInvite,
  meetingPoint, myUid, onSetMeetingPoint, onComputeOptimalPoint, onClearMeetingPoint, sessionId, onLeave,
  messages = [], onSendMessage, userName, userColor,
  isOwner = false, onRemoveMember, onCloseGroup,
  now = Date.now(), batterySaver = false, onToggleBatterySaver,
  sharingPaused = false, onToggleSharing, leaving = false,
}) {
  const liveCount = members.filter((m) => m.status !== "stale" && m.status !== "offline").length;
  const [open, setOpen] = useState(true);
  const [activeTab, setActiveTab] = useState("members"); // "members" | "chat"
  const [pinging, setPinging] = useState({});
  // Destructive owner actions need a second tap ("Confirmer ?") instead of a browser dialog
  const [confirming, setConfirming] = useState(null); // "close" | member id | null

  function confirmThen(key, action) {
    if (confirming === key) {
      setConfirming(null);
      action();
    } else {
      setConfirming(key);
      setTimeout(() => setConfirming((c) => (c === key ? null : c)), 4000);
    }
  }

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
      background: "var(--surface)",
      borderTop: "1px solid var(--border)",
      borderRadius: "24px 24px 0 0",
      boxShadow: "0 -8px 30px rgba(0,0,0,0.15)",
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
          <div style={{ width: 32, height: 4, background: "var(--border2)", borderRadius: 99 }} />
          
          {/* Tab buttons in header */}
          <div style={{ display: "flex", background: "var(--surface2)", padding: 3, borderRadius: 12, border: "1px solid var(--border)" }} onClick={e => e.stopPropagation()}>
            <button
              onClick={() => { setActiveTab("members"); if (!open) setOpen(true); }}
              style={{
                padding: "4px 12px", fontSize: 12, fontWeight: 800, border: "none", borderRadius: 9, cursor: "pointer",
                background: activeTab === "members" ? "var(--accent)" : "transparent",
                color: activeTab === "members" ? "#FFFFFF" : "var(--text-dim)",
                transition: "all 0.2s",
                display: "flex", alignItems: "center", gap: 5
              }}
            >
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/>
                <circle cx="9" cy="7" r="4"/>
                <path d="M23 21v-2a4 4 0 0 0-3-3.87"/>
                <path d="M16 3.13a4 4 0 0 1 0 7.75"/>
              </svg>
              Membres ({liveCount})
            </button>
            <button
              onClick={() => { setActiveTab("chat"); if (!open) setOpen(true); }}
              style={{
                padding: "4px 12px", fontSize: 12, fontWeight: 800, border: "none", borderRadius: 9, cursor: "pointer",
                background: activeTab === "chat" ? "var(--accent)" : "transparent",
                color: activeTab === "chat" ? "#FFFFFF" : "var(--text-dim)",
                display: "flex", alignItems: "center", gap: 5,
                transition: "all 0.2s"
              }}
            >
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
              </svg>
              Chat
              {messages.length > 0 && (
                <span style={{ fontSize: 10, background: "rgba(255,255,255,0.2)", padding: "1px 6px", borderRadius: 8 }}>
                  {messages.length}
                </span>
              )}
            </button>
          </div>

          {meetingPoint && activeTab === "members" && (
            <span style={{ fontSize: 11, background: "rgba(16,185,129,0.15)", color: "var(--success)", padding: "2px 8px", borderRadius: 10, fontWeight: 700, border: "1px solid rgba(16,185,129,0.25)" }}>
              RDV
            </span>
          )}
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          {/* GPS indicator */}
          <div style={{
            display: "flex", alignItems: "center", gap: 6,
            padding: "4px 10px", borderRadius: 20,
            background: geoStatus === "live" ? "rgba(16,185,129,0.12)" : "rgba(99,102,241,0.12)",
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

          <span style={{ color: "var(--text-dim)", fontSize: 12, fontWeight: 800, padding: "2px 6px" }}>
            {open ? "▼" : "▲"}
          </span>
        </div>
      </div>

      {open && activeTab === "chat" && (
        <div style={{ flex: 1, minHeight: 0, display: "flex", flexDirection: "column" }}>
          <Suspense fallback={<div style={{ padding: 20, fontSize: 13, color: "var(--text-dim)" }}>Chargement du chat…</div>}>
          <GroupChat
            sessionId={sessionId}
            myUid={myUid}
            myName={userName}
            myColor={userColor}
            members={members}
            messages={messages}
            onSendMessage={onSendMessage}
          />
          </Suspense>
        </div>
      )}

      {open && activeTab === "members" && (
        <div style={{ flex: 1, overflowY: "auto", display: "flex", flexDirection: "column", paddingBottom: 16 }}>
          {/* Action bar */}
          <div style={{ display: "flex", gap: 10, padding: "6px 20px 14px", overflowX: "auto", flexShrink: 0 }}>
            <ActionBtn icon={<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><line x1="19" y1="8" x2="19" y2="14"/><line x1="22" y1="11" x2="16" y2="11"/></svg>} label="Inviter" onClick={onInvite} primary />
            <ActionBtn icon={<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>} label="+ RDV" onClick={onSetMeetingPoint} accent />
            <ActionBtn icon={<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>} label="RDV Central" onClick={onComputeOptimalPoint} accent />
            <ActionBtn icon={<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>} label="REGROUP" onClick={onRegroup} danger />
            {onToggleSharing && (
              <ActionBtn
                icon={<span aria-hidden="true" style={{ fontSize: 13 }}>{sharingPaused ? "▶" : "⏸"}</span>}
                label={sharingPaused ? "Reprendre le partage" : "Mettre en pause le partage"}
                onClick={onToggleSharing}
              />
            )}
            <ActionBtn icon={<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>} label={leaving ? "Suppression…" : "Quitter et effacer mes données"} onClick={onLeave} />
            {isOwner && onCloseGroup && (
              <ActionBtn
                icon={<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>}
                label={confirming === "close" ? "Confirmer ?" : "Fermer le groupe"}
                onClick={() => confirmThen("close", onCloseGroup)}
                danger
              />
            )}
          </div>

          {/* 📍 Active Group RDV Status Card */}
          <div style={{ margin: "0 20px 14px", flexShrink: 0 }}>
            {meetingPoint ? (
              <div style={{
                padding: "12px 14px", borderRadius: 16,
                background: "var(--surface2)",
                border: "1px solid rgba(99,102,241,0.35)",
                display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10
              }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 10, fontWeight: 800, color: "var(--accent)", textTransform: "uppercase", letterSpacing: "0.04em", marginBottom: 2 }}>
                    Point de RDV du Groupe
                  </div>
                  <div style={{ fontWeight: 800, fontSize: 14, color: "var(--text)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {meetingPoint.name || "Point de rassemblement"}
                  </div>
                  <div style={{ fontSize: 11, color: "var(--text-dim)", marginTop: 2 }}>
                    Défini par {meetingPoint.setBy || "un membre"}
                  </div>
                </div>

                {onClearMeetingPoint && (
                  <button
                    onClick={onClearMeetingPoint}
                    title="Retirer ce point de RDV"
                    style={{
                      padding: "6px 12px", borderRadius: 10, fontSize: 11, fontWeight: 700, border: "1px solid rgba(239,68,68,0.3)", cursor: "pointer",
                      background: "rgba(239,68,68,0.1)", color: "#EF4444", flexShrink: 0,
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
                  background: "var(--surface2)",
                  border: "1px dashed var(--border2)",
                  display: "flex", alignItems: "center", justifyContent: "space-between",
                  cursor: "pointer"
                }}
              >
                <div style={{ fontSize: 12, color: "var(--text-dim)", fontWeight: 600 }}>
                  Aucun RDV défini pour le groupe
                </div>
                <span style={{ fontSize: 11, color: "var(--accent)", fontWeight: 700 }}>
                  + Définir
                </span>
              </div>
            )}
          </div>

          {/* Members list */}
          <div style={{ padding: "0 20px" }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 6 }}>
              <div style={{ fontSize: 11, fontWeight: 800, color: "var(--text-faint)", textTransform: "uppercase", letterSpacing: "0.04em" }}>
                Membres ({liveCount} en direct{members.length > liveCount ? ` · ${members.length - liveCount} hors ligne` : ""})
              </div>
              {onToggleBatterySaver && (
                <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 11, color: "var(--text-dim)", cursor: "pointer" }}>
                  <input type="checkbox" checked={batterySaver} onChange={onToggleBatterySaver} />
                  Économie de batterie
                </label>
              )}
            </div>
            {members.map((m) => {
              const dist = distBetween(you, m);
              const isPinging = pinging[m.id];
              const away = m.status === "stale" || m.status === "offline";
              return (
                <div key={m.id} style={{
                  display: "flex", alignItems: "center", gap: 12,
                  padding: "8px 0",
                  borderBottom: "1px solid var(--border)",
                  opacity: away ? 0.55 : 1,
                }}>
                  <Avatar name={m.name} color={m.color} isYou={m.isYou} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{
                      fontWeight: 600, fontSize: 14, color: "var(--text)",
                      display: "flex", alignItems: "center", gap: 6
                    }}>
                      {m.name}
                      {m.isYou && <span style={{ fontSize: 10, color: "var(--text-faint)", fontWeight: 400 }}>(vous)</span>}
                    </div>
                    <div style={{ fontSize: 11, color: "var(--text-dim)", marginTop: 1 }}>
                      {m.isYou
                        ? (geoStatus === "live" ? `GPS en direct · ±${geoAccuracy}m` : geoStatus === "paused" ? "Partage en pause" : "Obtention GPS…")
                        : away
                          ? `${m.status === "offline" ? "Hors ligne" : "Pas de signal"} · vu ${lastSeenLabel(m.lastSeen, now)}${dist ? ` · dernière position à ${dist}` : ""}`
                          : m.paused ? "Partage en pause"
                          : (dist ? `À ${dist}` : "Position en attente…")}
                    </div>
                  </div>
                  {!m.isYou && isOwner && onRemoveMember && (
                    <button
                      onClick={() => confirmThen(m.id, () => onRemoveMember(m))}
                      aria-label={`Retirer ${m.name} du groupe`}
                      style={{
                        padding: "5px 10px", borderRadius: 20, fontSize: 11, fontWeight: 600, flexShrink: 0,
                        background: confirming === m.id ? "#DC2626" : "transparent",
                        border: "1px solid rgba(239,68,68,0.45)",
                        color: confirming === m.id ? "#fff" : "var(--danger)",
                      }}
                    >
                      {confirming === m.id ? "Confirmer ?" : "Retirer"}
                    </button>
                  )}
                  {!m.isYou && (
                    <button
                      onClick={() => handlePing(m)}
                      disabled={isPinging}
                      style={{
                        padding: "5px 12px", borderRadius: 20,
                        background: isPinging ? "var(--surface2)" : "rgba(99,102,241,0.15)",
                        border: `1px solid ${isPinging ? "var(--border)" : "rgba(99,102,241,0.4)"}`,
                        color: isPinging ? "var(--text-faint)" : "var(--accent)",
                        fontSize: 11, fontWeight: 600, flexShrink: 0,
                        transition: "all 0.2s", display: "flex", alignItems: "center", gap: 4
                      }}
                    >
                      {isPinging ? (
                        "Envoyé ✓"
                      ) : (
                        <>
                          <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/>
                            <path d="M13.73 21a2 2 0 0 1-3.46 0"/>
                          </svg>
                          Ping
                        </>
                      )}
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
