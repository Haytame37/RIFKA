import { publicPageUrl } from "../lib/platform.js";

// Shown once in the Android app, before Android's own permission prompts.
// Google Play requires a "prominent disclosure" like this one before an app
// collects location while it is not on screen.

export const CONSENT_KEY = "rifqa-bg-location-consent-v1";

export function hasLocationConsent() {
  try {
    return localStorage.getItem(CONSENT_KEY) === "granted";
  } catch {
    return false;
  }
}

export function saveLocationConsent() {
  try {
    localStorage.setItem(CONSENT_KEY, "granted");
  } catch {
    // storage unavailable: the prompt will simply show again next time
  }
}

const point = { display: "flex", gap: 12, alignItems: "flex-start", fontSize: 14, lineHeight: 1.5 };

export default function LocationConsent({ onAccept, onDecline }) {
  return (
    <div role="dialog" aria-modal="true" aria-labelledby="consent-title" style={{
      position: "fixed", inset: 0, zIndex: 10000, background: "rgba(10,10,20,0.9)",
      backdropFilter: "blur(20px)", display: "flex", alignItems: "center", justifyContent: "center", padding: 20,
    }}>
      <div style={{
        background: "var(--surface)", color: "var(--text)", border: "1px solid var(--border)",
        borderRadius: 24, padding: "28px 22px", maxWidth: 420, width: "100%",
        boxShadow: "0 25px 60px rgba(0,0,0,0.5)",
      }}>
        <div style={{ fontSize: 40, textAlign: "center", marginBottom: 8 }} aria-hidden="true">📍</div>
        <h2 id="consent-title" style={{ fontSize: 20, fontWeight: 800, textAlign: "center", marginBottom: 18 }}>
          Partage de votre position
        </h2>

        <div style={{ display: "flex", flexDirection: "column", gap: 14, marginBottom: 24, color: "var(--text-dim)" }}>
          <div style={point}>
            <span aria-hidden="true">👥</span>
            <span>
              RIFQA envoie votre position <strong style={{ color: "var(--text)" }}>aux membres de ce groupe uniquement</strong>,
              pour qu'ils puissent vous retrouver.
            </span>
          </div>
          <div style={point}>
            <span aria-hidden="true">🔒</span>
            <span>
              Le partage continue <strong style={{ color: "var(--text)" }}>même quand l'application est fermée ou l'écran
              verrouillé</strong>, pour que le groupe vous voie et que vous receviez les alertes de regroupement.
            </span>
          </div>
          <div style={point}>
            <span aria-hidden="true">🔔</span>
            <span>Une notification permanente vous le rappelle tant que le partage est actif.</span>
          </div>
          <div style={point}>
            <span aria-hidden="true">🛑</span>
            <span>
              <strong style={{ color: "var(--text)" }}>« Quitter » arrête le partage</strong> et supprime votre position.
              Sinon, elle est effacée automatiquement après 24 h.
            </span>
          </div>
        </div>

        <p style={{ fontSize: 12, textAlign: "center", marginBottom: 14 }}>
          <a href={publicPageUrl("/privacy.html")} style={{ color: "var(--accent2)" }}>Politique de confidentialité</a>
        </p>

        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <button onClick={onAccept} style={{
            padding: 16, borderRadius: 16, border: "none", background: "var(--accent)", color: "#fff",
            fontWeight: 800, fontSize: 15, cursor: "pointer",
          }}>
            J'accepte et je partage ma position
          </button>
          <button onClick={onDecline} style={{
            padding: 14, borderRadius: 16, border: "1px solid var(--border)", background: "transparent",
            color: "var(--text-dim)", fontWeight: 700, fontSize: 14, cursor: "pointer",
          }}>
            Non merci, quitter le groupe
          </button>
        </div>
      </div>
    </div>
  );
}
