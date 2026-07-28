import { useState } from "react";
import { haversineKm, bearingDeg } from "../hooks/useGeoLocation.js";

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

export default function MemberSheet({
  members, you, geoStatus, geoAccuracy, onPing, onRegroup, onInvite,
  meetingPoint, proposals = [], myUid, onSetMeetingPoint, onVote, onDeleteProposal, onClearMeetingPoint, sessionId, onLeave
}) {
  const [open, setOpen] = useState(true);
  const [pinging, setPinging] = useState({});

  const others = members.filter(m => !m.isYou);

  function handlePing(m) {
    setPinging(p => ({ ...p, [m.id]: true }));
    if (onPing) onPing(m.id);
    setTimeout(() => setPinging(p => ({ ...p, [m.id]: false })), 3000);
  }

  const sheetHeight = open ? "auto" : "72px";

  return (
    <div style={{
      position: "absolute", bottom: 0, left: 0, right: 0, zIndex: 700,
      animation: "slide-up 0.4s cubic-bezier(0.22, 1, 0.36, 1)",
    }}>
      {/* Pill handle */}
      <div
        onClick={() => setOpen(o => !o)}
        style={{
          display: "flex", justifyContent: "center", paddingTop: 12, paddingBottom: 8,
          background: "var(--surface)", borderRadius: "20px 20px 0 0",
          borderTop: "1px solid var(--border)", cursor: "pointer"
        }}
      >
        <div style={{ width: 36, height: 4, background: "var(--border2)", borderRadius: 99 }} />
      </div>

      <div style={{ background: "var(--surface)", borderTop: "1px solid var(--border)", overflow: "hidden" }}>
        {/* Session header */}
        <div style={{ padding: "0 20px 16px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
          <div>
            <div style={{ fontWeight: 700, fontSize: 15, color: "var(--text)" }}>
              {members.length} membre{members.length > 1 ? "s" : ""} en ligne
            </div>
            <div style={{ fontSize: 11, color: "var(--text-faint)", marginTop: 2, fontFamily: "monospace" }}>
              SESSION: {sessionId?.toUpperCase?.()}
            </div>
          </div>
          <div style={{ display: "flex", gap: 8 }}>
            {/* GPS indicator */}
            <div style={{
              display: "flex", alignItems: "center", gap: 6,
              padding: "6px 10px", borderRadius: 20,
              background: geoStatus === "live" ? "rgba(16,185,129,0.1)" : "rgba(99,102,241,0.1)",
              border: `1px solid ${geoStatus === "live" ? "rgba(16,185,129,0.3)" : "rgba(99,102,241,0.3)"}`,
            }}>
              <div style={{
                width: 7, height: 7, borderRadius: "50%",
                background: geoStatus === "live" ? "var(--success)" : "var(--accent2)",
                boxShadow: geoStatus === "live" ? "0 0 8px var(--success)" : "none"
              }} />
              <span style={{ fontSize: 11, fontWeight: 600, color: geoStatus === "live" ? "var(--success)" : "var(--accent2)" }}>
                {geoStatus === "live" ? `GPS ±${geoAccuracy}m` : geoStatus === "waiting" ? "GPS…" : "GPS off"}
              </span>
            </div>
          </div>
        </div>

        {open && (
          <>
            {/* Action bar */}
            <div style={{ display: "flex", gap: 10, padding: "0 20px 16px", overflowX: "auto", paddingBottom: 16 }}>
              <ActionBtn icon="📋" label="Inviter" onClick={onInvite} primary />
              <ActionBtn icon="📍" label="+ Proposer RDV" onClick={onSetMeetingPoint} accent />
              <ActionBtn icon="🚨" label="REGROUP" onClick={onRegroup} danger />
              <ActionBtn icon="🚪" label="Quitter" onClick={onLeave} />
            </div>

            {/* 🗳️ Group RDV Proposals List & Voting */}
            {proposals.length > 0 && (
              <div style={{ margin: "0 20px 16px", display: "flex", flexDirection: "column", gap: 8 }}>
                <div style={{ fontSize: 11, fontWeight: 800, color: "var(--accent2)", textTransform: "uppercase", letterSpacing: "0.04em", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                  <span>🗳️ Proposals de RDV ({proposals.length})</span>
                  <span style={{ fontSize: 10, color: "var(--text-faint)", fontWeight: 500 }}>Votez pour votre favori</span>
                </div>

                <div style={{ display: "flex", flexDirection: "column", gap: 8, maxHeight: 180, overflowY: "auto" }}>
                  {proposals.map(p => {
                    const votesCount = p.votes?.length || 0;
                    const isLeader = meetingPoint && meetingPoint.proposalId === p.id;
                    const hasVoted = myUid && p.votes?.includes(myUid);
                    const isMine = myUid && p.proposedByUid === myUid;

                    return (
                      <div
                        key={p.id}
                        style={{
                          padding: "10px 14px", borderRadius: 14,
                          background: isLeader ? "linear-gradient(135deg, rgba(245,158,11,0.18), rgba(99,102,241,0.12))" : "rgba(255,255,255,0.05)",
                          border: isLeader ? "1px solid rgba(245,158,11,0.5)" : "1px solid rgba(255,255,255,0.1)",
                          display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10
                        }}
                      >
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                            <span style={{ fontWeight: 700, fontSize: 13, color: "white", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                              {p.name}
                            </span>
                            {isLeader && (
                              <span style={{ fontSize: 10, background: "#F59E0B", color: "black", fontWeight: 800, padding: "1px 6px", borderRadius: 8, flexShrink: 0 }}>
                                ⭐ RDV Gagnant
                              </span>
                            )}
                          </div>
                          <div style={{ fontSize: 11, color: "rgba(255,255,255,0.5)", marginTop: 2 }}>
                            Proposé par {p.proposedBy} {isMine ? "(vous)" : ""}
                          </div>
                        </div>

                        <div style={{ display: "flex", alignItems: "center", gap: 8, flexShrink: 0 }}>
                          <button
                            onClick={() => onVote && onVote(p.id)}
                            style={{
                              padding: "6px 12px", borderRadius: 10, fontSize: 12, fontWeight: 700, border: "none", cursor: "pointer",
                              background: hasVoted ? "linear-gradient(135deg, #6366F1, #8B5CF6)" : "rgba(255,255,255,0.1)",
                              color: hasVoted ? "white" : "rgba(255,255,255,0.7)",
                              boxShadow: hasVoted ? "0 2px 10px rgba(99,102,241,0.4)" : "none",
                              display: "flex", alignItems: "center", gap: 5, transition: "all 0.15s"
                            }}
                          >
                            <span>👍</span> {votesCount}
                          </button>

                          {isMine && onDeleteProposal && (
                            <button
                              onClick={() => onDeleteProposal(p.id)}
                              title="Retirer ma proposition"
                              style={{
                                width: 28, height: 28, borderRadius: 8, border: "none",
                                background: "rgba(239,68,68,0.15)", color: "#EF4444", fontSize: 12, cursor: "pointer",
                                display: "flex", alignItems: "center", justifyContent: "center"
                              }}
                            >
                              ✕
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Members list */}
            <div style={{ maxHeight: 260, overflowY: "auto", padding: "0 20px 24px" }}>
              {members.length === 0 && (
                <div style={{ textAlign: "center", padding: "24px 0", color: "var(--text-faint)", fontSize: 13 }}>
                  Partagez le code pour inviter vos amis
                </div>
              )}
              {members.map((m) => {
                const dist = distBetween(you, m);
                const isPinging = pinging[m.id];
                return (
                  <div key={m.id} style={{
                    display: "flex", alignItems: "center", gap: 12,
                    padding: "10px 0",
                    borderBottom: "1px solid var(--border)",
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
                      <div style={{ fontSize: 11, color: "var(--text-dim)", marginTop: 2 }}>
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
                          padding: "6px 14px", borderRadius: 20,
                          background: isPinging ? "var(--surface2)" : "rgba(99,102,241,0.15)",
                          border: `1px solid ${isPinging ? "var(--border)" : "rgba(99,102,241,0.4)"}`,
                          color: isPinging ? "var(--text-faint)" : "var(--accent2)",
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
          </>
        )}
      </div>
    </div>
  );
}

function ActionBtn({ icon, label, onClick, primary, accent, danger }) {
  return (
    <button
      onClick={onClick}
      style={{
        display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center",
        gap: 6, padding: "14px 16px", borderRadius: 16, flexShrink: 0,
        background: danger ? "rgba(239,68,68,0.12)" : primary ? "rgba(99,102,241,0.15)" : accent ? "rgba(99,102,241,0.12)" : "var(--surface2)",
        border: danger ? "1px solid rgba(239,68,68,0.3)" : primary ? "1px solid rgba(99,102,241,0.35)" : accent ? "1px solid rgba(99,102,241,0.3)" : "1px solid var(--border)",
        color: danger ? "var(--danger)" : primary ? "var(--accent2)" : accent ? "var(--accent2)" : "var(--text-dim)",
        fontSize: 12, fontWeight: 700, transition: "all 0.15s",
        minWidth: 80, minHeight: 68
      }}
      onMouseEnter={e => { e.currentTarget.style.filter = "brightness(1.15)"; }}
      onMouseLeave={e => { e.currentTarget.style.filter = "brightness(1)"; }}
    >
      <span style={{ fontSize: 24 }}>{icon}</span>
      {label}
    </button>
  );
}
