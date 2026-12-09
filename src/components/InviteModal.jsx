import QRCode from "qrcode";
import { useEffect, useState } from "react";
import { inviteLink, isNative } from "../lib/platform.js";
import { formatSessionCode } from "../lib/session.js";

export default function InviteModal({ sessionId, onClose }) {
  const [qrUrl, setQrUrl] = useState("");
  const [copied, setCopied] = useState(false);

  const link = inviteLink(sessionId);
  const canShare = isNative || typeof navigator.share === "function";

  async function share() {
    const text = "Rejoins mon groupe sur RIFQA pour qu'on ne se perde pas :";
    try {
      if (isNative) {
        const { Share } = await import("@capacitor/share");
        await Share.share({ title: "RIFQA", text, url: link, dialogTitle: "Inviter dans le groupe" });
      } else {
        await navigator.share({ title: "RIFQA", text, url: link });
      }
    } catch {
      // share sheet dismissed
    }
  }

  useEffect(() => {
    QRCode.toDataURL(link, {
      width: 220, margin: 2,
      color: { dark: "#0A0A0F", light: "#FFFFFF" }
    }).then(setQrUrl).catch((err) => {
      console.warn("QR code generation failed:", err);
      setQrUrl("error");
    });
  }, [link]);

  function copy() {
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(link).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2500); });
    } else {
      const el = document.createElement("textarea");
      el.value = link; document.body.appendChild(el); el.select();
      document.execCommand("copy"); document.body.removeChild(el);
      setCopied(true); setTimeout(() => setCopied(false), 2500);
    }
  }

  return (
    <div
      onClick={onClose}
      style={{
        position: "fixed", inset: 0, zIndex: 9000,
        background: "rgba(0,0,0,0.75)", backdropFilter: "blur(12px)",
        display: "flex", alignItems: "flex-end", justifyContent: "center",
        animation: "fadeIn 0.2s ease"
      }}
    >
      <div
        onClick={e => e.stopPropagation()}
        style={{
          width: "100%", maxWidth: 480,
          background: "var(--surface)", borderRadius: "24px 24px 0 0",
          border: "1px solid var(--border)", padding: "28px 28px 48px",
          animation: "slide-up 0.35s cubic-bezier(0.22, 1, 0.36, 1)"
        }}
      >
        {/* Handle */}
        <div style={{ display: "flex", justifyContent: "center", marginBottom: 24 }}>
          <div style={{ width: 40, height: 4, background: "var(--border2)", borderRadius: 99 }} />
        </div>

        <h2 style={{ fontWeight: 800, fontSize: 20, color: "var(--text)", marginBottom: 4 }}>
          Inviter des amis
        </h2>
        <p style={{ color: "var(--text-dim)", fontSize: 13, marginBottom: 28 }}>
          Scannez le QR code ou partagez le lien
        </p>

        {/* QR Code */}
        <div style={{
          background: "white", borderRadius: 20, padding: 20,
          display: "flex", alignItems: "center", justifyContent: "center",
          marginBottom: 24, minHeight: 200,
          boxShadow: "0 8px 32px rgba(0,0,0,0.3)"
        }}>
          {qrUrl === "error"
            ? <div style={{ color: "#555", fontSize: 13, textAlign: "center" }}>QR code indisponible : partagez le lien ou le code ci-dessous.</div>
            : qrUrl
            ? <img src={qrUrl} alt="QR code d'invitation au groupe" width={180} height={180} style={{ borderRadius: 8 }} />
            : <div style={{ color: "#aaa", fontSize: 12 }}>Génération…</div>
          }
        </div>

        {/* Session code */}
        <div style={{
          background: "var(--surface2)", border: "1px solid var(--border2)",
          borderRadius: 14, padding: "14px 18px", marginBottom: 14,
          display: "flex", alignItems: "center", justifyContent: "space-between"
        }}>
          <div>
            <div style={{ fontSize: 10, color: "var(--text-faint)", fontWeight: 600, letterSpacing: "0.08em", marginBottom: 4 }}>
              CODE DE SESSION
            </div>
            <div style={{
              fontFamily: "monospace", fontSize: 18, fontWeight: 700,
              color: "var(--accent2)", letterSpacing: "0.06em"
            }}>
              {formatSessionCode(sessionId)}
            </div>
          </div>
          <div style={{
            padding: "6px 10px", background: "rgba(99,102,241,0.1)",
            border: "1px solid rgba(99,102,241,0.3)", borderRadius: 8,
            fontSize: 11, color: "var(--accent2)", fontWeight: 600
          }}>
            CODE
          </div>
        </div>

        {/* Copy button */}
        <button
          onClick={copy}
          style={{
            width: "100%", padding: "16px",
            background: copied ? "rgba(16,185,129,0.15)" : "linear-gradient(135deg, var(--accent), #8B5CF6)",
            border: copied ? "1px solid rgba(16,185,129,0.4)" : "none",
            borderRadius: 14, fontSize: 15, fontWeight: 700,
            color: copied ? "var(--success)" : "white",
            boxShadow: copied ? "none" : "0 4px 20px rgba(99,102,241,0.35)",
            transition: "all 0.3s"
          }}
        >
          {copied ? "✓ Lien copié dans le presse-papier" : "📋 Copier le lien d'invitation"}
        </button>

        {canShare && (
          <button
            onClick={share}
            style={{
              width: "100%", padding: "14px", marginTop: 10,
              background: "transparent", border: "1px solid var(--border2)",
              borderRadius: 14, fontSize: 14, fontWeight: 700, color: "var(--text)", cursor: "pointer",
            }}
          >
            📤 Partager (WhatsApp, SMS…)
          </button>
        )}
      </div>
    </div>
  );
}
