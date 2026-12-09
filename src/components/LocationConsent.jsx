import { publicPageUrl, isNative } from "../lib/platform.js";
import { TRANSLATIONS } from "../config/i18n.js";

// Shown before the first location is shared, on the website and in the Android app,
// and before Android's own permission prompts (Google Play's "prominent disclosure").
// Says what is shared (name, live location), with whom (this group), for how long,
// and how to stop. Nothing is shared until the user accepts.

export const CONSENT_KEY = "rifqa-location-consent-v2";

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

export function currentLang() {
  try {
    const lang = localStorage.getItem("rifqa-lang");
    return TRANSLATIONS[lang] ? lang : "fr";
  } catch {
    return "fr";
  }
}

const point = { display: "flex", gap: 12, alignItems: "flex-start", fontSize: 14, lineHeight: 1.5 };

export default function LocationConsent({ onAccept, onDecline, lang = currentLang(), native = isNative }) {
  const t = TRANSLATIONS[lang] || TRANSLATIONS.fr;
  const rtl = lang === "ar";
  return (
    <div role="dialog" aria-modal="true" aria-labelledby="consent-title" dir={rtl ? "rtl" : "ltr"} lang={lang} style={{
      position: "fixed", inset: 0, zIndex: 10000, background: "rgba(10,10,20,0.9)",
      backdropFilter: "blur(20px)", display: "flex", alignItems: "center", justifyContent: "center", padding: 20,
    }}>
      <div style={{
        background: "var(--surface)", color: "var(--text)", border: "1px solid var(--border)",
        borderRadius: 24, padding: "28px 22px", maxWidth: 420, width: "100%", maxHeight: "92vh", overflowY: "auto",
        boxShadow: "0 25px 60px rgba(0,0,0,0.5)",
      }}>
        <div style={{ fontSize: 40, textAlign: "center", marginBottom: 8 }} aria-hidden="true">📍</div>
        <h2 id="consent-title" style={{ fontSize: 20, fontWeight: 800, textAlign: "center", marginBottom: 18 }}>
          {t.consentTitle}
        </h2>

        <div style={{ display: "flex", flexDirection: "column", gap: 14, marginBottom: 20, color: "var(--text-dim)" }}>
          <div style={point}><span aria-hidden="true">👥</span><span>{t.consentWho}</span></div>
          <div style={point}>
            <span aria-hidden="true">{native ? "🔒" : "🔆"}</span>
            <span>{native ? t.consentHowLongApp : t.consentHowLongWeb}</span>
          </div>
          <div style={point}><span aria-hidden="true">🗑️</span><span>{t.consentRetention}</span></div>
          <div style={point}><span aria-hidden="true">⏸️</span><span>{t.consentStop}</span></div>
        </div>

        <p style={{ fontSize: 12, textAlign: "center", marginBottom: 14 }}>
          <a href={publicPageUrl("/privacy.html")} style={{ color: "var(--accent2)" }}>{t.consentPrivacy}</a>
        </p>

        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <button onClick={onAccept} style={{
            padding: 16, borderRadius: 16, border: "none", background: "var(--accent)", color: "#fff",
            fontWeight: 800, fontSize: 15, cursor: "pointer",
          }}>
            {t.consentAccept}
          </button>
          <button onClick={onDecline} style={{
            padding: 14, borderRadius: 16, border: "1px solid var(--border)", background: "transparent",
            color: "var(--text-dim)", fontWeight: 700, fontSize: 14, cursor: "pointer",
          }}>
            {t.consentDecline}
          </button>
        </div>
      </div>
    </div>
  );
}
