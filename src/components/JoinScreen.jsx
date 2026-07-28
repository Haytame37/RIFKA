import { useState } from "react";

export default function JoinScreen({ onJoin, prefillSession = "" }) {
  const [name, setName] = useState("");
  const [code, setCode] = useState(prefillSession === "demo-session" ? "" : prefillSession);
  const [error, setError] = useState("");
  const [tab, setTab] = useState(prefillSession && prefillSession !== "demo-session" ? "join" : "create");

  const isCreate = tab === "create";

  function handleSubmit() {
    if (!name.trim()) return setError("Entrez votre prénom");
    if (!isCreate && !code.trim()) return setError("Entrez le code d'invitation");

    const sessionId = isCreate
      ? `${name.trim().toLowerCase()}-${Math.random().toString(36).slice(2, 7)}`
      : code.trim().toLowerCase().replace(/\s+/g, "-");

    onJoin({ sessionId, userName: name.trim() });
  }

  return (
    <div style={{
      minHeight: "100vh", background: "var(--bg)",
      display: "flex", alignItems: "center", justifyContent: "center",
      padding: "24px", position: "relative", overflow: "hidden"
    }}>
      {/* Background glow */}
      <div style={{
        position: "absolute", width: 600, height: 600,
        background: "radial-gradient(circle, rgba(99,102,241,0.08) 0%, transparent 70%)",
        top: "50%", left: "50%", transform: "translate(-50%, -50%)",
        pointerEvents: "none"
      }} />

      <div style={{
        width: "100%", maxWidth: 400, position: "relative", zIndex: 1,
        animation: "fadeUp 0.5s ease"
      }}>
        {/* Wordmark */}
        <div style={{ textAlign: "center", marginBottom: 48 }}>
          <div style={{
            display: "inline-flex", alignItems: "center", justifyContent: "center",
            width: 64, height: 64, borderRadius: 20,
            background: "linear-gradient(135deg, var(--accent), #8B5CF6)",
            boxShadow: "0 0 40px rgba(99,102,241,0.4)", marginBottom: 20
          }}>
            <svg width="32" height="32" viewBox="0 0 32 32" fill="none">
              <circle cx="16" cy="16" r="6" fill="white" />
              <circle cx="16" cy="16" r="10" fill="none" stroke="white" strokeWidth="1.5" strokeDasharray="3 3" opacity="0.6" />
              <path d="M16 6 L16 2 M16 30 L16 26 M6 16 L2 16 M30 16 L26 16" stroke="white" strokeWidth="1.5" strokeLinecap="round" opacity="0.5" />
            </svg>
          </div>
          <h1 style={{
            fontSize: 36, fontWeight: 800, letterSpacing: "-0.02em",
            color: "var(--text)",
            fontFamily: "'Space Grotesk', sans-serif"
          }}>
            RIFQA
          </h1>
          <p style={{ color: "var(--text-dim)", fontSize: 13, marginTop: 6, lineHeight: 1.5 }}>
            Suivez vos amis en temps réel.<br/>Sans compte, sans abonnement.
          </p>
        </div>

        {/* Tab switcher (Hide if invited via link) */}
        {(!prefillSession || prefillSession === "demo-session") ? (
          <div style={{
            display: "flex", background: "var(--surface2)",
            borderRadius: 14, padding: 4, marginBottom: 24,
            border: "1px solid var(--border)"
          }}>
            {["create", "join"].map((t) => (
              <button key={t} onClick={() => { setTab(t); setError(""); }}
                style={{
                  flex: 1, padding: "10px", borderRadius: 10, fontSize: 13,
                  fontWeight: 600, transition: "all 0.2s",
                  background: tab === t ? "var(--surface3)" : "transparent",
                  color: tab === t ? "var(--text)" : "var(--text-dim)",
                  boxShadow: tab === t ? "0 2px 8px rgba(0,0,0,0.3)" : "none",
                }}>
                {t === "create" ? "🚀 Créer un groupe" : "🔗 Rejoindre"}
              </button>
            ))}
          </div>
        ) : (
          <div style={{
            background: "rgba(16,185,129,0.1)", border: "1px solid rgba(16,185,129,0.2)",
            borderRadius: 14, padding: "12px 16px", marginBottom: 24,
            display: "flex", alignItems: "center", gap: 12
          }}>
            <span style={{ fontSize: 20 }}>👋</span>
            <div style={{ fontSize: 13, color: "var(--success)", fontWeight: 600, lineHeight: 1.4 }}>
              Vous avez été invité à rejoindre le groupe <span style={{ color: "var(--text)", fontWeight: 800 }}>{prefillSession.toUpperCase()}</span>
            </div>
          </div>
        )}

        {/* Card */}
        <div style={{
          background: "var(--surface)", border: "1px solid var(--border)",
          borderRadius: 20, padding: 28, boxShadow: "0 20px 60px rgba(0,0,0,0.4)"
        }}>
          {/* Name */}
          <div style={{ marginBottom: 16 }}>
            <label style={{
              display: "block", fontSize: 11, fontWeight: 600,
              color: "var(--text-dim)", letterSpacing: "0.06em",
              textTransform: "uppercase", marginBottom: 8
            }}>
              Votre prénom
            </label>
            <input
              value={name}
              onChange={(e) => { setName(e.target.value); setError(""); }}
              onKeyDown={(e) => e.key === "Enter" && handleSubmit()}
              placeholder="Ex: Haytame"
              autoFocus
              style={{
                width: "100%", padding: "16px",
                background: "var(--surface2)", border: "1px solid var(--border2)",
                borderRadius: 12, color: "var(--text)", fontSize: 15,
                transition: "border-color 0.2s, box-shadow 0.2s",
              }}
              onFocus={(e) => { e.target.style.borderColor = "var(--accent)"; e.target.style.boxShadow = "0 0 0 3px var(--accent-glow)"; }}
              onBlur={(e) => { e.target.style.borderColor = "var(--border2)"; e.target.style.boxShadow = "none"; }}
            />
          </div>

          {/* Session code (join only, hide if already prefilled) */}
          {!isCreate && (!prefillSession || prefillSession === "demo-session") && (
            <div style={{ marginBottom: 16 }}>
              <label style={{
                display: "block", fontSize: 11, fontWeight: 600,
                color: "var(--text-dim)", letterSpacing: "0.06em",
                textTransform: "uppercase", marginBottom: 8
              }}>
                Code d'invitation
              </label>
              <input
                value={code}
                onChange={(e) => { setCode(e.target.value); setError(""); }}
                onKeyDown={(e) => e.key === "Enter" && handleSubmit()}
                placeholder="Ex: haytame-a8x3z"
                style={{
                  width: "100%", padding: "16px",
                  background: "var(--surface2)", border: "1px solid var(--border2)",
                  borderRadius: 12, color: "var(--text)", fontSize: 15,
                  fontFamily: "monospace", letterSpacing: "0.05em",
                  transition: "border-color 0.2s, box-shadow 0.2s",
                }}
                onFocus={(e) => { e.target.style.borderColor = "var(--accent)"; e.target.style.boxShadow = "0 0 0 3px var(--accent-glow)"; }}
                onBlur={(e) => { e.target.style.borderColor = "var(--border2)"; e.target.style.boxShadow = "none"; }}
              />
            </div>
          )}

          {error && (
            <div style={{
              color: "var(--danger)", fontSize: 12, marginBottom: 16,
              padding: "8px 12px", background: "rgba(239,68,68,0.1)",
              borderRadius: 8, border: "1px solid rgba(239,68,68,0.2)"
            }}>
              {error}
            </div>
          )}

          <button
            onClick={handleSubmit}
            style={{
              width: "100%", padding: "16px",
              background: "linear-gradient(135deg, var(--accent), #8B5CF6)",
              color: "white", borderRadius: 12, fontSize: 15, fontWeight: 700,
              boxShadow: "0 4px 20px rgba(99,102,241,0.4)",
              transition: "opacity 0.2s, transform 0.1s",
            }}
            onMouseEnter={(e) => { e.target.style.opacity = "0.9"; e.target.style.transform = "translateY(-1px)"; }}
            onMouseLeave={(e) => { e.target.style.opacity = "1"; e.target.style.transform = "translateY(0)"; }}
            onMouseDown={(e) => { e.target.style.transform = "translateY(1px)"; }}
          >
            {isCreate ? "Créer mon groupe →" : "Rejoindre le groupe →"}
          </button>
        </div>

        <p style={{
          textAlign: "center", marginTop: 20, fontSize: 11,
          color: "var(--text-faint)", lineHeight: 1.6
        }}>
          Aucun compte requis · Chiffrement Firebase · GPS sur appareil uniquement
        </p>
      </div>
    </div>
  );
}
