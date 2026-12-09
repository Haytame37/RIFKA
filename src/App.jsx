import { useState, useEffect, useRef, lazy, Suspense } from "react";
import LandingPage from "./components/LandingPage.jsx";
import { isValidSessionId, normalizeSessionCode } from "./lib/session.js";
import { isNative } from "./lib/platform.js";

// The map screen (Leaflet + Firestore listeners) and the auth screen are only
// downloaded when needed, so the landing page loads fast on mobile data.
const JoinScreen = lazy(() => import("./components/JoinScreen.jsx"));
const MainApp = lazy(() => import("./MainApp.jsx"));

function ScreenLoader() {
  return (
    <div role="status" aria-live="polite" style={{
      minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center",
      background: "var(--lp-bg, #0A0A0F)", color: "var(--lp-text-2, #8888AA)", fontSize: 14,
    }}>
      Chargement…
    </div>
  );
}

const STORAGE_KEY = "rifqa-session-v2";

function loadSaved() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    return saved && isValidSessionId(saved.sessionId) && saved.userName ? saved : null;
  } catch {
    return null;
  }
}

function readUrlSession() {
  const code = normalizeSessionCode(new URLSearchParams(window.location.search).get("s") || "");
  return isValidSessionId(code) ? code : "";
}

export default function App() {
  const [urlSession, setUrlSession] = useState(readUrlSession);
  // /?action=delete-account (linked from public/delete-account.html) opens the deletion form
  const [wantsDelete] = useState(() => new URLSearchParams(window.location.search).get("action") === "delete-account");

  // The app opens straight on sign-in: the marketing page is for the website
  const homeView = isNative ? "login" : "landing";
  const [authView, setAuthView] = useState(() => (wantsDelete ? "login" : homeView));
  const [authTab, setAuthTab] = useState("signin");
  const [session, setSession] = useState(() => {
    if (wantsDelete) return null;
    const saved = loadSaved();
    if (urlSession && saved?.sessionId !== urlSession) return null;
    return saved;
  });

  const sessionRef = useRef(session);
  sessionRef.current = session;

  // Android app: invite links (https://rifka-demo.web.app/?s=…) open the app directly
  useEffect(() => {
    if (!isNative) return undefined;
    let handle = null;
    import("@capacitor/app").then(({ App: CapApp }) => {
      handle = CapApp.addListener("appUrlOpen", ({ url }) => {
        const code = normalizeSessionCode(url);
        if (!isValidSessionId(code)) return;
        if (sessionRef.current) return; // already in a group: leave it first
        setUrlSession(code);
        setAuthView("login");
      }).catch(() => null);
    });
    return () => {
      handle?.then((h) => h?.remove());
    };
  }, []);

  // Message left by MainApp when "leave and delete my data" could not finish
  const [leaveNotice, setLeaveNotice] = useState("");
  useEffect(() => {
    if (session) return;
    try {
      const notice = sessionStorage.getItem("rifqa-leave-notice");
      if (notice) {
        setLeaveNotice(notice);
        sessionStorage.removeItem("rifqa-leave-notice");
      }
    } catch { /* storage unavailable */ }
  }, [session]);

  // Sync saved theme globally at app start
  useEffect(() => {
    const savedTheme = localStorage.getItem("rifqa-theme") || "light";
    document.documentElement.setAttribute("data-theme", savedTheme);
  }, []);

  function handleJoin(s) {
    // Only what is needed to resume: never store email or uid in localStorage
    const toSave = { sessionId: s.sessionId, userName: s.userName };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(toSave));
    try {
      const newUrl = `${window.location.pathname}?s=${encodeURIComponent(s.sessionId)}`;
      window.history.replaceState(null, "", newUrl);
    } catch {
      // history API unavailable (e.g. sandboxed iframe): not critical
    }
    setSession(toSave);
  }

  function handleLeave() {
    localStorage.removeItem(STORAGE_KEY);
    try {
      window.history.replaceState(null, "", window.location.pathname);
    } catch {
      // history API unavailable (e.g. sandboxed iframe): not critical
    }
    setSession(null);
    setUrlSession("");
    setAuthView(homeView);
    setAuthTab("signin");
  }

  function handleOpenAuth(tab = "signin") {
    setAuthTab(tab);
    setAuthView("login");
  }

  const noticeBanner = leaveNotice && (
    <div role="status" style={{
      position: "fixed", top: 12, left: 12, right: 12, zIndex: 10001, maxWidth: 520, margin: "0 auto",
      background: "#1E293B", color: "#F8FAFC", borderRadius: 14, padding: "12px 14px",
      display: "flex", gap: 10, alignItems: "center", fontSize: 13, boxShadow: "0 10px 30px rgba(0,0,0,0.35)",
    }}>
      <span style={{ flex: 1 }}>{leaveNotice}</span>
      <button onClick={() => setLeaveNotice("")} aria-label="Fermer" style={{
        background: "transparent", border: "none", color: "#F8FAFC", fontSize: 16, cursor: "pointer",
      }}>✕</button>
    </div>
  );

  if (!session) {
    if (authView === "login") {
      return (
        <Suspense fallback={<ScreenLoader />}>
          {noticeBanner}
          <JoinScreen
            key={urlSession}
            onJoin={handleJoin}
            prefillSession={urlSession}
            defaultTab={authTab}
            openDeleteAccount={wantsDelete}
            onBack={() => setAuthView("landing")}
          />
        </Suspense>
      );
    }
    return (
      <>
        {noticeBanner}
        <LandingPage onOpenAuth={handleOpenAuth} />
      </>
    );
  }

  // The group screen is not translated yet (French): keep it left-to-right
  if (typeof document !== "undefined") {
    document.documentElement.dir = "ltr";
  }

  return (
    <Suspense fallback={<ScreenLoader />}>
      <MainApp
        sessionId={session.sessionId}
        userName={session.userName}
        onLeave={handleLeave}
      />
    </Suspense>
  );
}
