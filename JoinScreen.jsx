import { useState } from "react";
import { Users } from "lucide-react";

const BG = "#1C1410"; const PANEL = "#271C16"; const PANEL2 = "#332419";
const LINE = "#4A3B2D"; const SAND = "#EDE1CC"; const SAND_DIM = "#A69783";
const SAND_FAINT = "#6B5D4F"; const LANTERN = "#D9A441"; const RUST = "#C1613A";

export default function JoinScreen({ onJoin, prefillSession = "demo-session" }) {
  const [name, setName] = useState("");
  const [code, setCode] = useState(prefillSession);
  const [error, setError] = useState("");

  function handleJoin() {
    if (!name.trim()) return setError("Entrez votre prénom");
    if (!code.trim()) return setError("Entrez un code de session");
    onJoin({
      sessionId: code.trim().toLowerCase().replace(/\s+/g, "-"),
      userName: name.trim(),
    });
  }

  return (
    <div style={{ background: BG, minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "'Inter', sans-serif", padding: 24 }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Cinzel:wght@700&family=Inter:wght@400;600;700&family=IBM+Plex+Mono:wght@400;500&display=swap');
        @keyframes rifqa-in { from{opacity:0;transform:translateY(20px)} to{opacity:1;transform:translateY(0)} }
        .ji:focus { outline:none; border-color:#D9A441!important; box-shadow:0 0 0 3px rgba(217,164,65,0.15)!important; }
        .jb { transition: filter .15s, transform .15s; }
        .jb:hover { filter:brightness(1.1); transform:translateY(-1px); }
        .jb:active { transform:translateY(0); }
      `}</style>

      <div style={{ animation: "rifqa-in 0.5s ease", width: "100%", maxWidth: 400 }}>
        {/* Logo */}
        <div style={{ textAlign: "center", marginBottom: 36 }}>
          <div style={{ fontFamily: "'Cinzel', serif", fontWeight: 700, fontSize: 44, letterSpacing: "0.06em", color: SAND }}>RIFQA</div>
          <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: 11, color: SAND_FAINT, letterSpacing: "0.12em", marginTop: 4 }}>رفقاء · COMPANIONS</div>
          <div style={{ width: 48, height: 2, background: `linear-gradient(90deg,transparent,${LANTERN},transparent)`, margin: "14px auto 0" }} />
          <div style={{ fontSize: 13, color: SAND_DIM, marginTop: 16, lineHeight: 1.6 }}>
            A group that never loses each other —<br />even where GPS can't follow.
          </div>
        </div>

        {/* Card */}
        <div style={{ background: PANEL, border: `1px solid ${LINE}`, borderRadius: 20, padding: 32 }}>
          {/* Name */}
          <div style={{ marginBottom: 16 }}>
            <label style={{ display: "block", fontSize: 10.5, color: SAND_DIM, fontFamily: "'IBM Plex Mono', monospace", letterSpacing: "0.07em", marginBottom: 7 }}>
              VOTRE PRÉNOM
            </label>
            <input className="ji" value={name} onChange={(e) => { setName(e.target.value); setError(""); }}
              onKeyDown={(e) => e.key === "Enter" && handleJoin()}
              placeholder="ex: Youssef" autoFocus
              style={{ width: "100%", background: PANEL2, border: `1px solid ${LINE}`, borderRadius: 10, padding: "11px 14px", color: SAND, fontSize: 14, boxSizing: "border-box", transition: "border-color .2s,box-shadow .2s" }} />
          </div>

          {/* Session code */}
          <div style={{ marginBottom: error ? 12 : 24 }}>
            <label style={{ display: "block", fontSize: 10.5, color: SAND_DIM, fontFamily: "'IBM Plex Mono', monospace", letterSpacing: "0.07em", marginBottom: 7 }}>
              CODE DE SESSION
            </label>
            <input className="ji" value={code} onChange={(e) => { setCode(e.target.value); setError(""); }}
              onKeyDown={(e) => e.key === "Enter" && handleJoin()}
              placeholder="ex: demo-session"
              style={{ width: "100%", background: PANEL2, border: `1px solid ${LINE}`, borderRadius: 10, padding: "11px 14px", color: SAND, fontSize: 14, boxSizing: "border-box", transition: "border-color .2s,box-shadow .2s" }} />
          </div>

          {error && <div style={{ color: RUST, fontSize: 12, marginBottom: 16 }}>{error}</div>}

          <button className="jb" onClick={handleJoin}
            style={{ width: "100%", background: LANTERN, color: "#241708", border: "none", borderRadius: 12, padding: "13px", fontWeight: 700, fontSize: 15, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: 8, boxShadow: `0 6px 24px rgba(217,164,65,0.3)` }}>
            <Users size={17} /> Rejoindre le groupe
          </button>
        </div>

        <div style={{ textAlign: "center", marginTop: 18, fontSize: 11, color: SAND_FAINT, fontFamily: "'IBM Plex Mono', monospace" }}>
          Partagez le code · Aucun compte requis
        </div>
      </div>
    </div>
  );
}
