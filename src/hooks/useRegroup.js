import { useEffect, useRef, useState } from "react";
import { db, doc, setDoc, onSnapshot, serverTimestamp } from "../config/firebase.js";
import { isFreshEvent, toMillis, expiryDate } from "../lib/presence.js";
import { notify } from "../lib/notify.js";
import { playPingSound } from "../lib/sounds.js";

/**
 * Group alerts: REGROUP (everyone) and ping (one member).
 * Alerts older than 2 minutes are ignored, so someone joining late is not woken by
 * an old alert. Returns the alert to show, and the actions to send alerts.
 * `onToast(text)` shows a short message.
 */
export function useRegroup({ sessionId, joined, uid, userName, sendMessage, onToast }) {
  const [regroupAlert, setRegroupAlert] = useState(null);
  const lastRegroupId = useRef(null);
  const lastPingId = useRef(null);
  const toastRef = useRef(onToast);
  toastRef.current = onToast;

  useEffect(() => {
    if (!sessionId || !joined) return undefined;
    return onSnapshot(doc(db, "sessions", sessionId, "meta", "regroup"), (snap) => {
      if (!snap.exists()) return;
      const d = snap.data();
      if (!d.active || !d.id || d.id === lastRegroupId.current) return;
      lastRegroupId.current = d.id;
      if (!isFreshEvent(toMillis(d.triggeredAt) ?? d.id)) return;
      if (d.triggeredBy !== uid) {
        setRegroupAlert(d);
        notify("🚨 RIFQA — REGROUPEMENT URGENT", {
          body: `${d.triggeredByName} demande le rassemblement immédiat du groupe !`,
          requireInteraction: true,
          tag: "rifqa-regroup",
          key: `regroup:${d.id}`,
          vibrate: [600, 200, 600, 200, 600],
        });
      } else {
        toastRef.current?.("🚨 Demande de regroupement envoyée au groupe !");
      }
    }, (err) => console.error("Regroup listener error:", err));
  }, [sessionId, joined, uid]);

  useEffect(() => {
    if (!sessionId || !joined) return undefined;
    return onSnapshot(doc(db, "sessions", sessionId, "meta", "ping"), (snap) => {
      if (!snap.exists()) return;
      const d = snap.data();
      if (d.to !== uid || !d.pingId || d.pingId === lastPingId.current) return;
      lastPingId.current = d.pingId;
      if (!isFreshEvent(d.ts)) return;
      playPingSound();
      toastRef.current?.(`🔔 ${d.from} vous cherche !`);
      notify("🔔 RIFQA — NOUVEAU PING", {
        body: `${d.from} cherche à vous joindre !`,
        tag: "rifqa-ping",
        key: `ping:${d.pingId}`,
      });
    }, (err) => console.error("Ping listener error:", err));
  }, [sessionId, joined, uid]);

  /** Resolves to true when the alert was sent. */
  async function triggerRegroup() {
    try {
      await setDoc(doc(db, "sessions", sessionId, "meta", "regroup"), {
        id: Date.now(),
        active: true,
        triggeredBy: uid,
        triggeredByName: userName,
        triggeredAt: serverTimestamp(),
        expiresAt: expiryDate(),
      });
      sendMessage(`🚨 REGROUPEMENT URGENT demandé par ${userName} !`, "system");
      return true;
    } catch (err) {
      console.error("Regroup failed:", err);
      return false;
    }
  }

  /** Resolves to true when the ping was sent. */
  async function sendPing(targetUid) {
    try {
      await setDoc(doc(db, "sessions", sessionId, "meta", "ping"), {
        pingId: Date.now(),
        to: targetUid,
        from: userName,
        fromUid: uid,
        ts: Date.now(),
        expiresAt: expiryDate(),
      });
      return true;
    } catch (err) {
      console.error("Ping failed:", err);
      return false;
    }
  }

  return { regroupAlert, dismissRegroup: () => setRegroupAlert(null), triggerRegroup, sendPing };
}
