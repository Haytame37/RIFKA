import { X, Copy, Check, ExternalLink } from "lucide-react";
import { useState, useEffect } from "react";
import QRCode from "qrcode";

const PANEL = "#271C16"; const PANEL2 = "#332419"; const LINE = "#4A3B2D";
const SAND = "#EDE1CC"; const SAND_DIM = "#A69783"; const SAND_FAINT = "#6B5D4F";
const LANTERN = "#D9A441"; const GREEN = "#7FB3A3";

export default function QRModal({ sessionId, onClose }) {
  const [copied, setCopied] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState("");
  const [qrError, setQrError] = useState(false);

  // Always use the live production URL so QR works from any phone
  const baseUrl = "https://rifka-demo.web.app";
  const shareUrl = `${baseUrl}/?s=${encodeURIComponent(sessionId)}`;

  useEffect(() => {
    // Generate QR code 100% locally in browser canvas
    QRCode.toDataURL(shareUrl, {
      width: 240,
      margin: 1,
      color: {
        dark: "#1C1410",
        light: "#FFFFFF"
      }
    })
      .then((url) => {
        setQrDataUrl(url);
        setQrError(false);
      })
      .catch((err) => {
        console.error("QR Generation error:", err);
        setQrError(true);
      });
  }, [shareUrl]);

  function copyLink() {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(shareUrl)
        .then(() => { setCopied(true); setTimeout(() => setCopied(false), 2500); })
        .catch(fallbackCopy);
    } else {
      fallbackCopy();
    }
  }

  function fallbackCopy() {
    const el = document.createElement("textarea");
    el.value = shareUrl;
    document.body.appendChild(el);
    el.select();
    document.execCommand("copy");
    document.body.removeChild(el);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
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
        boxShadow: "0 10px 40px rgba(0,0,0,0.6)"
      }}>
        <button onClick={onClose} style={{ position: "absolute", top: 14, right: 14, background: "none", border: "none", cursor: "pointer", color: SAND_FAINT }}>
          <X size={18} />
        </button>

        <div style={{ fontFamily: "'Cinzel',serif", fontWeight: 700, fontSize: 16, color: SAND, marginBottom: 4 }}>
          Inviter le groupe
        </div>
        <div style={{ fontSize: 12, color: SAND_DIM, marginBottom: 18 }}>
          Scannez avec l'appareil photo du téléphone
        </div>

        {/* Local Canvas-Generated QR Code */}
        <div style={{
          display: "flex", alignItems: "center", justifyContent: "center",
          background: "#fff", borderRadius: 14, padding: 14, marginBottom: 18,
          minHeight: 200, boxShadow: "0 4px 12px rgba(0,0,0,0.2)"
        }}>
          {qrDataUrl ? (
            <img
              src={qrDataUrl}
              alt="QR Code RIFQA"
              width={180} height={180}
              style={{ borderRadius: 6 }}
            />
          ) : !qrError ? (
            <div style={{ color: "#666", fontSize: 12, fontWeight: 500 }}>Génération du QR Code…</div>
          ) : (
            <div style={{ color: "#C1613A", fontSize: 12, padding: 8 }}>
              Utilisez le lien direct ci-dessous
            </div>
          )}
        </div>

        {/* Session code badge */}
        <div style={{ background: PANEL2, border: `1px solid ${LINE}`, borderRadius: 10, padding: "10px 14px", marginBottom: 12 }}>
          <div style={{ fontSize: 10, color: SAND_FAINT, fontFamily: "'IBM Plex Mono',monospace", marginBottom: 3 }}>
            CODE SESSION
          </div>
          <div style={{ fontSize: 18, fontWeight: 700, color: LANTERN, fontFamily: "'IBM Plex Mono',monospace", letterSpacing: "0.08em" }}>
            {sessionId}
          </div>
        </div>

        {/* Direct link */}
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
      </div>
    </div>
  );
}
