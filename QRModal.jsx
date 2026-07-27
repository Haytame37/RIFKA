import { X, Copy, Check, ExternalLink } from "lucide-react";
import { useState } from "react";

const PANEL = "#271C16"; const PANEL2 = "#332419"; const LINE = "#4A3B2D";
const SAND = "#EDE1CC"; const SAND_DIM = "#A69783"; const SAND_FAINT = "#6B5D4F";
const LANTERN = "#D9A441"; const GREEN = "#7FB3A3";

export default function QRModal({ sessionId, onClose }) {
  const [copied, setCopied] = useState(false);
  const [qrLoaded, setQrLoaded] = useState(false);
  const [qrError, setQrError] = useState(false);

  // Always use the live production URL so QR works from any phone
  const baseUrl = "https://rifka-demo.web.app";
  const shareUrl = `${baseUrl}/?s=${encodeURIComponent(sessionId)}`;

  // Google Charts QR API — extremely reliable, no auth needed
  const qrSrc = `https://chart.googleapis.com/chart?cht=qr&chs=200x200&chl=${encodeURIComponent(shareUrl)}&choe=UTF-8`;

  function copyLink() {
    navigator.clipboard.writeText(shareUrl)
      .then(() => { setCopied(true); setTimeout(() => setCopied(false), 2500); })
      .catch(() => {
        // Fallback for phones that block clipboard
        const el = document.createElement("textarea");
        el.value = shareUrl;
        document.body.appendChild(el);
        el.select();
        document.execCommand("copy");
        document.body.removeChild(el);
        setCopied(true);
        setTimeout(() => setCopied(false), 2500);
      });
  }

  return (
    <div onClick={onClose} style={{
      position: "fixed", inset: 0, zIndex: 9998,
      background: "rgba(28,20,16,0.88)", backdropFilter: "blur(8px)",
      display: "flex", alignItems: "center", justifyContent: "center", padding: 20,
    }}>
      <div onClick={(e) => e.stopPropagation()} style={{
        background: PANEL, border: `1px solid ${LINE}`, borderRadius: 20,
        padding: 28, maxWidth: 340, width: "100%", textAlign: "center", position: "relative",
      }}>
        <button onClick={onClose} style={{ position: "absolute", top: 14, right: 14, background: "none", border: "none", cursor: "pointer", color: SAND_FAINT }}>
          <X size={18} />
        </button>

        <div style={{ fontFamily: "'Cinzel',serif", fontWeight: 700, fontSize: 15, color: SAND, marginBottom: 4 }}>
          Inviter le groupe
        </div>
        <div style={{ fontSize: 12, color: SAND_DIM, marginBottom: 20 }}>
          Scannez avec l'appareil photo du téléphone
        </div>

        {/* QR Code */}
        <div style={{
          display: "flex", alignItems: "center", justifyContent: "center",
          background: "#fff", borderRadius: 14, padding: 12, marginBottom: 18,
          minHeight: 200,
        }}>
          {!qrError ? (
            <img
              src={qrSrc}
              alt="QR Code RIFQA"
              width={176} height={176}
              style={{ display: qrLoaded ? "block" : "none", borderRadius: 4 }}
              onLoad={() => setQrLoaded(true)}
              onError={() => setQrError(true)}
            />
          ) : null}
          {!qrLoaded && !qrError && (
            <div style={{ color: "#999", fontSize: 12 }}>Chargement QR…</div>
          )}
          {qrError && (
            <div style={{ color: "#C1613A", fontSize: 12, padding: 8 }}>
              QR indisponible — utilisez le lien ci-dessous
            </div>
          )}
        </div>

        {/* Session code badge */}
        <div style={{ background: PANEL2, border: `1px solid ${LINE}`, borderRadius: 10, padding: "10px 14px", marginBottom: 14 }}>
          <div style={{ fontSize: 10, color: SAND_FAINT, fontFamily: "'IBM Plex Mono',monospace", marginBottom: 3 }}>
            SESSION CODE
          </div>
          <div style={{ fontSize: 17, fontWeight: 700, color: LANTERN, fontFamily: "'IBM Plex Mono',monospace", letterSpacing: "0.08em" }}>
            {sessionId}
          </div>
        </div>

        {/* Direct link — always visible */}
        <div style={{ background: PANEL2, border: `1px solid ${LINE}`, borderRadius: 10, padding: "8px 12px", marginBottom: 14, wordBreak: "break-all" }}>
          <div style={{ fontSize: 10, color: SAND_FAINT, fontFamily: "'IBM Plex Mono',monospace", marginBottom: 4 }}>
            LIEN DIRECT
          </div>
          <a href={shareUrl} target="_blank" rel="noreferrer"
            style={{ fontSize: 11, color: GREEN, textDecoration: "none", fontFamily: "'IBM Plex Mono',monospace", display: "flex", alignItems: "center", justifyContent: "center", gap: 4 }}>
            rifka-demo.web.app/?s={sessionId} <ExternalLink size={11} />
          </a>
        </div>

        {/* Copy button */}
        <button onClick={copyLink} style={{
          width: "100%", background: copied ? GREEN : LANTERN, color: "#241708",
          border: "none", borderRadius: 10, padding: "11px", fontWeight: 700,
          fontSize: 13, cursor: "pointer", display: "flex", alignItems: "center",
          justifyContent: "center", gap: 7, transition: "background .2s",
        }}>
          {copied ? <Check size={15} /> : <Copy size={15} />}
          {copied ? "Lien copié !" : "Copier le lien d'invitation"}
        </button>

        <div style={{ marginTop: 14, fontSize: 11, color: SAND_FAINT, lineHeight: 1.5 }}>
          Votre ami ouvre le lien → entre son prénom → apparaît sur la carte
        </div>
      </div>
    </div>
  );
}
