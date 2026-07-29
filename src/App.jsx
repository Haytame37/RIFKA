import { useState, useEffect } from "react";
import LandingPage from "./components/LandingPage.jsx";
import JoinScreen from "./components/JoinScreen.jsx";
import MainApp from "./MainApp.jsx";

const STORAGE_KEY = "rifqa-session-v2";

function loadSaved() {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY)) || null; }
  catch { return null; }
}

export default function App() {
  const urlSession = new URLSearchParams(window.location.search).get("s");
  const [authView, setAuthView] = useState("landing");
  const [authTab, setAuthTab] = useState("signin");
  const [session, setSession] = useState(() => {
    const saved = loadSaved();
    if (urlSession && saved?.sessionId !== urlSession) return null;
    return saved;
  });

  // Sync saved theme globally at app start
  useEffect(() => {
    const savedTheme = localStorage.getItem("rifqa-theme") || "light";
    document.documentElement.setAttribute("data-theme", savedTheme);
  }, []);

  function handleJoin(s) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(s));
    try {
      const newUrl = `${window.location.pathname}?s=${encodeURIComponent(s.sessionId)}`;
      window.history.replaceState(null, "", newUrl);
    } catch (_) {}
    setSession(s);
  }

  function handleLeave() {
    localStorage.removeItem(STORAGE_KEY);
    try {
      window.history.replaceState(null, "", window.location.pathname);
    } catch (_) {}
    setSession(null);
    setAuthView("landing");
    setAuthTab("signin");
  }

  function handleOpenAuth(tab = "signin") {
    setAuthTab(tab);
    setAuthView("login");
  }

  if (!session) {
    if (authView === "login") {
      return (
        <JoinScreen
          onJoin={handleJoin}
          prefillSession={urlSession || ""}
          defaultTab={authTab}
          onBack={() => setAuthView("landing")}
        />
      );
    }
    return <LandingPage onOpenAuth={handleOpenAuth} prefillSession={urlSession || ""} />;
  }

  return (
    <MainApp
      sessionId={session.sessionId}
      userName={session.userName}
      onLeave={handleLeave}
    />
  );
}
