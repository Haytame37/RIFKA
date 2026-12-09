import { useState, useEffect } from "react";
import { Sun, Moon, Globe } from "lucide-react";
import RifqaLogo from "./RifqaLogo.jsx";
import {
  auth, createUserWithEmailAndPassword, signInWithEmailAndPassword, updateProfile, signInAnonymously,
  sendEmailVerification, sendPasswordResetEmail,
} from "../config/firebase.js";
import { LANGUAGES, TRANSLATIONS } from "../config/i18n.js";
import { normalizeSessionCode, isValidSessionId, formatSessionCode } from "../lib/session.js";
import { createGroup, assertJoinable, GroupError } from "../lib/groups.js";
import { publicPageUrl, isNative } from "../lib/platform.js";
import DeleteAccount from "./DeleteAccount.jsx";

function authErrorMessage(err) {
  switch (err?.code) {
    case "auth/email-already-in-use":
      return "Cet email est déjà utilisé. Veuillez vous connecter.";
    case "auth/invalid-credential":
    case "auth/user-not-found":
    case "auth/wrong-password":
      return "Email ou mot de passe incorrect.";
    case "auth/invalid-email":
      return "Adresse email invalide.";
    case "auth/weak-password":
      return "Mot de passe trop faible (6 caractères minimum).";
    case "auth/too-many-requests":
      return "Trop de tentatives. Réessayez dans quelques minutes.";
    case "auth/network-request-failed":
      return "Pas de connexion internet. Vérifiez votre réseau et réessayez.";
    case "auth/operation-not-allowed":
      return "Ce mode de connexion n'est pas activé sur le serveur.";
    default:
      return "Une erreur est survenue. Réessayez.";
  }
}

export default function JoinScreen({ onJoin, prefillSession = "", defaultTab = "signin", onBack, openDeleteAccount = false }) {
  const [showDelete, setShowDelete] = useState(openDeleteAccount);
  const [tab, setTab] = useState(defaultTab === "guest" ? "guest" : defaultTab); // "signin" | "signup" | "guest"
  
  // Theme state
  const [theme, setTheme] = useState(() => localStorage.getItem("rifqa-theme") || "light");
  const [lang, setLang] = useState(() => localStorage.getItem("rifqa-lang") || "fr");

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem("rifqa-theme", theme);
  }, [theme]);

  const toggleTheme = () => setTheme(t => t === "dark" ? "light" : "dark");
  const t = TRANSLATIONS[lang] || TRANSLATIONS.fr;

  // Screen readers and spell-checkers need the page language
  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
  }, [lang]);

  // Form fields
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState(prefillSession);
  const [guestMode, setGuestMode] = useState(prefillSession ? "join" : "create");
  
  const [error, setError] = useState("");
  const arrow = lang === "ar" ? "←" : "→";
  const [info, setInfo] = useState("");

  // Never says whether an account exists for this e-mail (no account enumeration)
  async function handleForgotPassword() {
    setError("");
    setInfo("");
    if (!email.trim() || !email.includes("@")) return setError(t.enterEmailFirst);
    try {
      await sendPasswordResetEmail(auth, email.trim());
    } catch (err) {
      if (err?.code === "auth/network-request-failed") return setError(authErrorMessage(err));
      console.warn("Password reset:", err?.code);
    }
    setInfo(t.resetSent);
  }
  const [loading, setLoading] = useState(false);

  // Handle Form Submission
  // Every path either joins an EXISTING group, creates a NEW one, or shows an error.
  // Nothing is created by mistake: a typed code must match a live group.

  /** "" = create a new group; a code = join it; null = invalid code (error shown). */
  function typedCode() {
    const typed = normalizeSessionCode(code);
    if (!typed) return "";
    if (!isValidSessionId(typed)) {
      setError("Code de groupe invalide (lettres, chiffres et tirets uniquement).");
      return null;
    }
    return typed;
  }

  async function enterGroup(uid, sessionCode) {
    if (sessionCode) {
      await assertJoinable(sessionCode, uid); // throws GroupError with a clear message
      return sessionCode;
    }
    return createGroup(uid);
  }

  async function run(action) {
    setLoading(true);
    try {
      await action();
    } catch (err) {
      console.error(err);
      setError(err instanceof GroupError ? err.message : authErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  async function handleSubmit() {
    setError("");

    // 1. GUEST MODE: create a group, or join one with its code
    if (tab === "guest") {
      if (!name.trim()) return setError("Entrez votre prénom ou pseudo");
      if (guestMode === "join" && !code.trim()) return setError("Entrez le code d'invitation");
      const sessionCode = guestMode === "create" ? "" : typedCode();
      if (sessionCode === null) return;

      return run(async () => {
        const user = auth.currentUser ?? (await signInAnonymously(auth)).user;
        const sessionId = await enterGroup(user.uid, sessionCode);
        onJoin({ sessionId, userName: name.trim() });
      });
    }

    // 2. SIGN UP MODE
    if (tab === "signup") {
      if (!name.trim()) return setError("Entrez votre prénom ou pseudo");
      if (!email.trim() || !email.includes("@")) return setError("Entrez une adresse email valide");
      if (!password || password.length < 6) return setError("Le mot de passe doit contenir au moins 6 caractères");
      const sessionCode = typedCode();
      if (sessionCode === null) return;

      return run(async () => {
        const userCred = await createUserWithEmailAndPassword(auth, email.trim(), password);
        await updateProfile(userCred.user, { displayName: name.trim() });
        // Confirms the address belongs to the user (does not block joining the group)
        sendEmailVerification(userCred.user).catch((err) => console.warn("Verification email:", err?.code));
        const sessionId = await enterGroup(userCred.user.uid, sessionCode);
        onJoin({ sessionId, userName: name.trim() });
      });
    }

    // 3. SIGN IN MODE
    if (tab === "signin") {
      if (!email.trim() || !email.includes("@")) return setError("Entrez votre email");
      if (!password) return setError("Entrez votre mot de passe");
      const sessionCode = typedCode();
      if (sessionCode === null) return;

      return run(async () => {
        const userCred = await signInWithEmailAndPassword(auth, email.trim(), password);
        const displayName = userCred.user?.displayName || email.split("@")[0];
        const sessionId = await enterGroup(userCred.user.uid, sessionCode);
        onJoin({ sessionId, userName: displayName });
      });
    }
  }

  const isDark = theme === "dark";

  return (
    <div style={{
      minHeight: "100vh",
      width: "100%",
      background: "var(--lp-bg)",
      color: "var(--lp-text)",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      padding: "clamp(20px, 3.5vw, 40px)",
      position: "relative",
      overflow: "hidden",
      boxSizing: "border-box"
    }}>
      {/* Top controls (Back + Language + Theme Toggle) */}
      <div style={{
        position: "absolute",
        top: 20,
        left: 20,
        right: 20,
        zIndex: 20,
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between"
      }}>
        {onBack ? (
          <button
            onClick={onBack}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 6,
              padding: "8px 16px",
              borderRadius: 20,
              background: "var(--lp-bg-section)",
              border: "1px solid var(--lp-border-2)",
              color: "var(--lp-text)",
              fontSize: 13,
              fontWeight: 600,
              cursor: "pointer",
              backdropFilter: "blur(8px)",
              transition: "all 0.2s"
            }}
          >
            {t.backHome}
          </button>
        ) : <div />}

        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          {/* Language Selector */}
          <div style={{
            display: "flex",
            alignItems: "center",
            gap: 4,
            background: "var(--lp-bg-section)",
            border: "1px solid var(--lp-border-2)",
            borderRadius: 12,
            padding: "4px 8px"
          }}>
            <Globe size={14} style={{ color: "var(--lp-text-3)" }} />
            <select
              aria-label="Langue"
              value={lang}
              onChange={(e) => {
                setLang(e.target.value);
                localStorage.setItem("rifqa-lang", e.target.value);
              }}
              style={{
                background: "transparent",
                border: "none",
                color: "var(--lp-text)",
                fontSize: 12,
                fontWeight: 700,
                outline: "none",
                cursor: "pointer"
              }}
            >
              {LANGUAGES.map(l => (
                <option key={l.code} value={l.code} style={{ background: "var(--lp-bg-card-s)", color: "var(--lp-text)" }}>
                  {l.flag} {l.label}
                </option>
              ))}
            </select>
          </div>

          {/* Theme Toggle */}
          <button
            onClick={toggleTheme}
            title={isDark ? "Mode clair" : "Mode sombre"}
            style={{
              width: 38,
              height: 38,
              borderRadius: 12,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              background: "var(--lp-bg-section)",
              border: "1px solid var(--lp-border-2)",
              color: "var(--lp-text)",
              cursor: "pointer"
            }}
          >
            {isDark ? <Sun size={17} /> : <Moon size={17} />}
          </button>
        </div>
      </div>

      {/* Background glow orb */}
      <div style={{
        position: "absolute", width: 600, height: 600,
        background: "radial-gradient(circle, rgba(37, 99, 235, 0.1) 0%, transparent 70%)",
        top: "50%", left: "50%", transform: "translate(-50%, -50%)",
        pointerEvents: "none"
      }} />

      <div style={{
        width: "100%", maxWidth: 540, position: "relative", zIndex: 1,
        animation: "fadeUp 0.4s ease", margin: "60px auto 0"
      }}>
        {/* LOGO BRAND HEADER */}
        <div style={{ textAlign: "center", marginBottom: 32 }}>
          <RifqaLogo size={80} layout="vertical" animated={true} />
          <p style={{ color: "var(--lp-text-2)", fontSize: 15, marginTop: 14, lineHeight: 1.6, maxWidth: 480, marginLeft: "auto", marginRight: "auto" }}>
            {t.loginHeaderTitle}
          </p>
        </div>

        {/* INVITATION LINK BANNER */}
        {prefillSession && (
          <div style={{
            background: "rgba(16, 185, 129, 0.12)",
            border: "1px solid rgba(16, 185, 129, 0.3)",
            borderRadius: 14, padding: "12px 16px", marginBottom: 20,
            display: "flex", alignItems: "center", gap: 10
          }}>
            <span style={{ fontSize: 18 }}>👋</span>
            <div style={{ fontSize: 13, color: "#10B981", fontWeight: 600, lineHeight: 1.4 }}>
              Vous avez été invité à rejoindre le groupe <span style={{ color: "var(--lp-text)", fontWeight: 800 }}>{formatSessionCode(prefillSession)}</span>
            </div>
          </div>
        )}

        {/* TAB SWITCHER — 2 Standard Auth Tabs */}
        <div style={{
          display: "flex",
          background: "var(--lp-bg-section)",
          borderRadius: 16,
          padding: 5,
          marginBottom: 20,
          border: "1px solid var(--lp-border)"
        }}>
          {[
            { id: "signin", label: `🔑 ${t.signin}` },
            { id: "signup", label: `✨ ${t.signup}` }
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => { setTab(t.id); setError(""); }}
              style={{
                flex: 1,
                padding: "12px",
                borderRadius: 12,
                fontSize: 13,
                fontWeight: 700,
                transition: "all 0.2s",
                background: tab === t.id ? "var(--lp-accent)" : "transparent",
                color: tab === t.id ? "#FFFFFF" : "var(--lp-text-2)",
                border: "none",
                boxShadow: tab === t.id ? "0 4px 14px rgba(37, 99, 235, 0.3)" : "none",
                cursor: "pointer"
              }}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* MAIN AUTH CARD */}
        <div style={{
          background: "var(--lp-bg-card-s)",
          border: "1px solid var(--lp-border-2)",
          borderRadius: 28,
          padding: "clamp(24px, 4vw, 36px)",
          boxShadow: "0 20px 60px rgba(0,0,0,0.2)"
        }}>

          {/* SIGN IN TAB CONTENT */}
          {tab === "signin" && (
            <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              <div>
                <label htmlFor="join-emailLabel-1" style={{ display: "block", fontSize: 11, fontWeight: 700, color: "var(--lp-text-3)", textTransform: "uppercase", marginBottom: 6, letterSpacing: "0.05em" }}>
                  {t.emailLabel}
                </label>
                <input
                  id="join-emailLabel-1"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => { setEmail(e.target.value); setError(""); }}
                  onKeyDown={(e) => e.key === "Enter" && handleSubmit()}
                  placeholder="votre.email@exemple.com"
                  autoFocus
                  style={{
                    width: "100%", padding: "14px 16px",
                    background: "var(--lp-bg-input)", border: "1px solid var(--lp-border-2)",
                    borderRadius: 14, color: "var(--lp-text)", fontSize: 15,
                    outline: "none"
                  }}
                />
              </div>

              <div>
                <label htmlFor="join-passwordLabel-2" style={{ display: "block", fontSize: 11, fontWeight: 700, color: "var(--lp-text-3)", textTransform: "uppercase", marginBottom: 6, letterSpacing: "0.05em" }}>
                  {t.passwordLabel}
                </label>
                <input
                  id="join-passwordLabel-2"
                  type="password"
                  autoComplete={tab === "signup" ? "new-password" : "current-password"}
                  value={password}
                  onChange={(e) => { setPassword(e.target.value); setError(""); }}
                  onKeyDown={(e) => e.key === "Enter" && handleSubmit()}
                  placeholder="••••••••"
                  style={{
                    width: "100%", padding: "14px 16px",
                    background: "var(--lp-bg-input)", border: "1px solid var(--lp-border-2)",
                    borderRadius: 14, color: "var(--lp-text)", fontSize: 15,
                    outline: "none"
                  }}
                />
                <button type="button" onClick={handleForgotPassword} style={{
                  marginTop: 8, background: "none", border: "none", padding: 0, cursor: "pointer",
                  color: "var(--lp-accent-l)", fontSize: 12, fontWeight: 600, fontFamily: "inherit",
                }}>
                  {t.forgotPassword}
                </button>
              </div>
            </div>
          )}

          {/* SIGN UP TAB CONTENT */}
          {tab === "signup" && (
            <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              <div>
                <label htmlFor="join-nameLabel-3" style={{ display: "block", fontSize: 11, fontWeight: 700, color: "var(--lp-text-3)", textTransform: "uppercase", marginBottom: 6, letterSpacing: "0.05em" }}>
                  {t.nameLabel}
                </label>
                <input
                  id="join-nameLabel-3"
                  type="text"
                  value={name}
                  onChange={(e) => { setName(e.target.value); setError(""); }}
                  onKeyDown={(e) => e.key === "Enter" && handleSubmit()}
                  placeholder="Ex: Haytame"
                  maxLength={30}
                  autoFocus
                  style={{
                    width: "100%", padding: "14px 16px",
                    background: "var(--lp-bg-input)", border: "1px solid var(--lp-border-2)",
                    borderRadius: 14, color: "var(--lp-text)", fontSize: 15,
                    outline: "none"
                  }}
                />
              </div>

              <div>
                <label htmlFor="join-emailLabel-4" style={{ display: "block", fontSize: 11, fontWeight: 700, color: "var(--lp-text-3)", textTransform: "uppercase", marginBottom: 6, letterSpacing: "0.05em" }}>
                  {t.emailLabel}
                </label>
                <input
                  id="join-emailLabel-4"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => { setEmail(e.target.value); setError(""); }}
                  onKeyDown={(e) => e.key === "Enter" && handleSubmit()}
                  placeholder="votre.email@exemple.com"
                  style={{
                    width: "100%", padding: "14px 16px",
                    background: "var(--lp-bg-input)", border: "1px solid var(--lp-border-2)",
                    borderRadius: 14, color: "var(--lp-text)", fontSize: 15,
                    outline: "none"
                  }}
                />
              </div>

              <div>
                <label htmlFor="join-passwordLabel-5" style={{ display: "block", fontSize: 11, fontWeight: 700, color: "var(--lp-text-3)", textTransform: "uppercase", marginBottom: 6, letterSpacing: "0.05em" }}>
                  {t.passwordLabel}
                </label>
                <input
                  id="join-passwordLabel-5"
                  type="password"
                  autoComplete={tab === "signup" ? "new-password" : "current-password"}
                  value={password}
                  onChange={(e) => { setPassword(e.target.value); setError(""); }}
                  onKeyDown={(e) => e.key === "Enter" && handleSubmit()}
                  placeholder="••••••••"
                  style={{
                    width: "100%", padding: "14px 16px",
                    background: "var(--lp-bg-input)", border: "1px solid var(--lp-border-2)",
                    borderRadius: 14, color: "var(--lp-text)", fontSize: 15,
                    outline: "none"
                  }}
                />
              </div>
            </div>
          )}

          {/* GUEST TAB CONTENT */}
          {tab === "guest" && (
            <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              <div>
                <label htmlFor="join-nameLabel-6" style={{ display: "block", fontSize: 11, fontWeight: 700, color: "var(--lp-text-3)", textTransform: "uppercase", marginBottom: 6, letterSpacing: "0.05em" }}>
                  {t.nameLabel}
                </label>
                <input
                  id="join-nameLabel-6"
                  type="text"
                  value={name}
                  onChange={(e) => { setName(e.target.value); setError(""); }}
                  onKeyDown={(e) => e.key === "Enter" && handleSubmit()}
                  placeholder="Ex: Haytame"
                  maxLength={30}
                  autoFocus
                  style={{
                    width: "100%", padding: "14px 16px",
                    background: "var(--lp-bg-input)", border: "1px solid var(--lp-border-2)",
                    borderRadius: 14, color: "var(--lp-text)", fontSize: 15,
                    outline: "none"
                  }}
                />
              </div>

              {!prefillSession && (
                <div>
                  <div style={{ display: "flex", gap: 8, marginBottom: 12 }}>
                    <button
                      type="button"
                      onClick={() => setGuestMode("create")}
                      style={{
                        flex: 1, padding: "10px", borderRadius: 10, fontSize: 12, fontWeight: 700,
                        background: guestMode === "create" ? "rgba(37, 99, 235, 0.15)" : "transparent",
                        color: guestMode === "create" ? "var(--lp-accent-l)" : "var(--lp-text-3)",
                        border: guestMode === "create" ? "1px solid var(--lp-accent-l)" : "1px solid var(--lp-border)",
                        cursor: "pointer"
                      }}
                    >
                      🚀 Créer un groupe
                    </button>
                    <button
                      type="button"
                      onClick={() => setGuestMode("join")}
                      style={{
                        flex: 1, padding: "10px", borderRadius: 10, fontSize: 12, fontWeight: 700,
                        background: guestMode === "join" ? "rgba(37, 99, 235, 0.15)" : "transparent",
                        color: guestMode === "join" ? "var(--lp-accent-l)" : "var(--lp-text-3)",
                        border: guestMode === "join" ? "1px solid var(--lp-accent-l)" : "1px solid var(--lp-border)",
                        cursor: "pointer"
                      }}
                    >
                      🔗 Rejoindre un code
                    </button>
                  </div>

                  {guestMode === "join" && (
                    <div>
                      <label htmlFor="join-inviteCodeLabel-7" style={{ display: "block", fontSize: 11, fontWeight: 700, color: "var(--lp-text-3)", textTransform: "uppercase", marginBottom: 6, letterSpacing: "0.05em" }}>
                        {t.inviteCodeLabel}
                      </label>
                      <input
                        id="join-inviteCodeLabel-7"
                        type="text"
                        value={code}
                        onChange={(e) => { setCode(e.target.value); setError(""); }}
                        onKeyDown={(e) => e.key === "Enter" && handleSubmit()}
                        placeholder="Ex: K7M2-Q9XW-4C"
                        maxLength={80}
                        autoCapitalize="characters"
                        style={{
                          width: "100%", padding: "14px 16px",
                          background: "var(--lp-bg-input)", border: "1px solid var(--lp-border-2)",
                          borderRadius: 14, color: "var(--lp-text)", fontSize: 15,
                          fontFamily: "monospace", outline: "none"
                        }}
                      />
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {info && (
            <div role="status" style={{
              color: "var(--lp-text)", fontSize: 13, marginTop: 14,
              padding: "10px 14px", background: "rgba(37,99,235,0.1)",
              borderRadius: 10, border: "1px solid rgba(37,99,235,0.25)"
            }}>
              {info}
            </div>
          )}

          {error && (
            <div role="alert" style={{
              color: "#EF4444", fontSize: 13, marginTop: 14,
              padding: "10px 14px", background: "rgba(239,68,68,0.1)",
              borderRadius: 10, border: "1px solid rgba(239,68,68,0.2)"
            }}>
              {error}
            </div>
          )}

          <button
            onClick={handleSubmit}
            disabled={loading}
            style={{
              width: "100%", padding: "16px 18px", marginTop: 22,
              background: "var(--lp-accent)",
              color: "#FFFFFF", borderRadius: 16, fontSize: 15, fontWeight: 700,
              boxShadow: "0 8px 25px rgba(37, 99, 235, 0.35)",
              border: "none", cursor: "pointer",
              opacity: loading ? 0.7 : 1
            }}
          >
            {loading ? "Veuillez patienter..." : (
              tab === "signin" ? `${t.signin} ${arrow}` : (tab === "signup" ? `${t.signup} ${arrow}` : `${t.openMap} ${arrow}`)
            )}
          </button>

          {tab !== "guest" && (
            <p style={{ textAlign: "center", marginTop: 16, fontSize: 13, color: "var(--lp-text-3)" }}>
              {t.noAccount}{" "}
              <button
                type="button"
                onClick={() => { setTab("guest"); setError(""); }}
                style={{
                  background: "none", border: "none", color: "var(--lp-accent-l)",
                  fontWeight: 600, cursor: "pointer", fontSize: 13, fontFamily: "inherit"
                }}
              >
                {t.continueGuest} {arrow}
              </button>
            </p>
          )}
        </div>

        <p style={{
          textAlign: "center", marginTop: 20, fontSize: 11,
          color: "var(--lp-text-3)", lineHeight: 1.6
        }}>
          🔒 {isNative ? t.guestNoticeApp : t.guestNotice}
        </p>

        <nav aria-label={t.legalNav} style={{
          display: "flex", flexWrap: "wrap", justifyContent: "center", gap: "6px 14px",
          marginTop: 12, fontSize: 12,
        }}>
          <a href={publicPageUrl("/privacy.html")} style={legalLink}>{t.privacyLink}</a>
          <a href={publicPageUrl("/terms.html")} style={legalLink}>{t.termsLink}</a>
          <button type="button" onClick={() => setShowDelete(true)} style={{ ...legalLink, background: "none", border: "none", cursor: "pointer", fontFamily: "inherit", padding: 0 }}>
            {t.deleteAccountLink}
          </button>
        </nav>
      </div>
      {showDelete && <DeleteAccount onClose={() => setShowDelete(false)} />}
    </div>
  );
}

const legalLink = { color: "var(--lp-text-3)", textDecoration: "underline", fontSize: 12 };
