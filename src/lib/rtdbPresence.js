// Optional instant presence with the Realtime Database.
//
// Firestore cannot tell when a phone disappears; the 30 s heartbeat covers it, but
// slowly. When VITE_FIREBASE_DATABASE_URL is set, each member also keeps a tiny
// presence/{sessionId}/{uid} entry in the Realtime Database, and the server flips it
// to offline the moment the connection drops (onDisconnect), even if the browser
// never got to run any code. Loaded on demand: no cost when the variable is unset.
// Rules: database.rules.json (tested in tests/database.rules.test.js).

import { app } from "../config/firebase.js";

const DATABASE_URL = import.meta.env.VITE_FIREBASE_DATABASE_URL;
export const rtdbPresenceEnabled = Boolean(DATABASE_URL);

let dbPromise = null;
function database() {
  dbPromise ??= import("firebase/database").then((mod) => {
    const db = mod.getDatabase(app, DATABASE_URL);
    if (import.meta.env.VITE_USE_EMULATORS === "true") mod.connectDatabaseEmulator(db, "127.0.0.1", 9000);
    return { mod, db };
  });
  return dbPromise;
}

/**
 * Marks me online in `sessionId` and asks the server to mark me offline when my
 * connection drops. Returns a function that marks me offline and stops.
 */
export function startPresence(sessionId, uid) {
  if (!rtdbPresenceEnabled) return () => {};
  let stopped = false;
  let cleanup = () => {};
  database().then(({ mod, db }) => {
    if (stopped) return;
    const mine = mod.ref(db, `presence/${sessionId}/${uid}`);
    const connected = mod.ref(db, ".info/connected");
    const off = mod.onValue(connected, async (snap) => {
      if (snap.val() !== true) return;
      try {
        await mod.onDisconnect(mine).set({ online: false, lastChanged: mod.serverTimestamp() });
        await mod.set(mine, { online: true, lastChanged: mod.serverTimestamp() });
      } catch (err) {
        console.warn("Realtime presence unavailable:", err);
      }
    });
    cleanup = () => {
      off();
      mod.set(mine, { online: false, lastChanged: mod.serverTimestamp() }).catch(() => {});
    };
  }).catch((err) => console.warn("Realtime Database unavailable:", err));
  return () => {
    stopped = true;
    cleanup();
  };
}

/** Calls `onChange({ [uid]: { online, lastChanged } })` on every presence change. */
export function watchPresence(sessionId, onChange) {
  if (!rtdbPresenceEnabled) return () => {};
  let off = () => {};
  let stopped = false;
  database().then(({ mod, db }) => {
    if (stopped) return;
    off = mod.onValue(mod.ref(db, `presence/${sessionId}`), (snap) => onChange(snap.val() || {}),
      (err) => console.warn("Presence listener error:", err));
  }).catch((err) => console.warn("Realtime Database unavailable:", err));
  return () => {
    stopped = true;
    off();
  };
}
