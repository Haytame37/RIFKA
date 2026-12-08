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

  if (!session) {
    if (authView === "login") {
      return (
        <Suspense fallback={<ScreenLoader />}>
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
    return <LandingPage onOpenAuth={handleOpenAuth} />;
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
