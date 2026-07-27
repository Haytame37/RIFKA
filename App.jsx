import { useState } from "react";
import JoinScreen from "./JoinScreen.jsx";
import Rifqa from "./rifqa_mvp.jsx";

const STORAGE_KEY = "rifqa-session";

function loadSaved() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
}

export default function App() {
  const prefill = new URLSearchParams(window.location.search).get("s") || "demo-session";
  const [session, setSession] = useState(() => loadSaved());

  function handleJoin(s) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(s));
    setSession(s);
  }

  // If joined via QR link with a different session, clear saved and show join screen
  if (session && prefill !== "demo-session" && session.sessionId !== prefill) {
    localStorage.removeItem(STORAGE_KEY);
    return <JoinScreen onJoin={handleJoin} prefillSession={prefill} />;
  }

  if (!session) return <JoinScreen onJoin={handleJoin} prefillSession={prefill} />;
  return <Rifqa sessionId={session.sessionId} userName={session.userName} />;
}
