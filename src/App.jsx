import { useState } from "react";
import JoinScreen from "./components/JoinScreen.jsx";
import MainApp from "./MainApp.jsx";

const STORAGE_KEY = "rifqa-session-v2";

function loadSaved() {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY)) || null; }
  catch { return null; }
}

export default function App() {
  const urlSession = new URLSearchParams(window.location.search).get("s");
  const [session, setSession] = useState(() => {
    const saved = loadSaved();
    // If URL has a different session, force join screen
    if (urlSession && saved?.sessionId !== urlSession) return null;
    return saved;
  });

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
  }

  if (!session) {
    return <JoinScreen onJoin={handleJoin} prefillSession={urlSession || ""} />;
  }

  return (
    <MainApp
      sessionId={session.sessionId}
      userName={session.userName}
      onLeave={handleLeave}
    />
  );
}
