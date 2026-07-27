import { useEffect } from "react";
import { AlertTriangle } from "lucide-react";

export default function RegroupBanner({ alert, onDismiss }) {
  useEffect(() => {
    if (!alert) return;
    const t = setTimeout(onDismiss, 6000);
    return () => clearTimeout(t);
  }, [alert]);

  if (!alert) return null;

  return (
    <div onClick={onDismiss} style={{
      position: "fixed", inset: 0, zIndex: 9999,
      display: "flex", alignItems: "center", justifyContent: "center",
      background: "rgba(28,20,16,0.85)", backdropFilter: "blur(6px)",
      animation: "reg-in 0.3s ease",
    }}>
      <style>{`
        @keyframes reg-in{from{opacity:0;transform:scale(0.92)}to{opacity:1;transform:scale(1)}}
        @keyframes reg-pulse{0%,100%{box-shadow:0 0 0 0 rgba(193,97,58,0.6)}50%{box-shadow:0 0 0 24px rgba(193,97,58,0)}}
      `}</style>
      <div style={{
        background: "#271C16", border: "2px solid #C1613A", borderRadius: 20,
        padding: "36px 48px", textAlign: "center", maxWidth: 360, cursor: "pointer",
        animation: "reg-pulse 1.2s ease infinite",
      }}>
        <AlertTriangle size={40} color="#C1613A" style={{ marginBottom: 16 }} />
        <div style={{ fontFamily: "'Cinzel',serif", fontWeight: 700, fontSize: 22, color: "#EDE1CC", marginBottom: 8 }}>REGROUP !</div>
        <div style={{ fontSize: 14, color: "#A69783", marginBottom: 16, lineHeight: 1.5 }}>
          <strong style={{ color: "#EDE1CC" }}>{alert.triggeredByName}</strong> demande au groupe de se retrouver.
        </div>
        <div style={{ fontSize: 11, color: "#6B5D4F", fontFamily: "'IBM Plex Mono',monospace" }}>Cliquez pour fermer · 6s</div>
      </div>
    </div>
  );
}
