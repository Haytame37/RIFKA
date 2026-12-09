import { useEffect, useMemo, useRef, useState } from "react";
import { db, doc, setDoc, onSnapshot, collection, serverTimestamp } from "../config/firebase.js";
import { haversineMeters } from "../lib/geo.js";
import { isMemberOnline, shouldWritePosition, expiryDate } from "../lib/presence.js";
import { isNative } from "../lib/platform.js";

export const MEMBER_COLORS = [
  "#6366F1", "#10B981", "#F59E0B", "#EF4444",
  "#8B5CF6", "#EC4899", "#14B8A6", "#F97316",
];

export const colorFor = (uid) => (uid ? MEMBER_COLORS[uid.charCodeAt(0) % MEMBER_COLORS.length] : MEMBER_COLORS[0]);

/**
 * Publishes my position and follows the group's members.
 * - position checked every 2 s, written on movement (≥ 10 m) or as a 15 s heartbeat
 * - never writes unless the group is open for me (`groupOk`)
 * - `joined` becomes true once my member document exists: the security rules only let
 *   members read the group, so every other listener waits for it
 * - Android app: hands my identity to the background reporter (native/locationService)
 */
export function usePresence({ sessionId, uid, fbStatus, groupOk, userName, geo, now }) {
  const [members, setMembers] = useState([]);
  const [joined, setJoined] = useState(false);
  const geoRef = useRef(geo);
  useEffect(() => { geoRef.current = geo; }, [geo]);
  const lastWriteRef = useRef(null);
  const color = colorFor(uid);

  // Mark offline when the page is closed (best effort: mobile browsers may skip it;
  // the heartbeat staleness covers that case)
  useEffect(() => {
    if (!uid || !sessionId) return undefined;
    const markOffline = () => {
      setDoc(doc(db, "sessions", sessionId, "members", uid),
        { online: false, updatedAt: serverTimestamp() }, { merge: true })
        .catch(() => {}); // page is unloading: nobody to tell
    };
    window.addEventListener("beforeunload", markOffline);
    window.addEventListener("pagehide", markOffline);
    return () => {
      window.removeEventListener("beforeunload", markOffline);
      window.removeEventListener("pagehide", markOffline);
    };
  }, [sessionId, uid]);

  useEffect(() => {
    if (fbStatus !== "online" || !groupOk || !uid) return undefined;
    let cancelled = false;

    const writePosition = (force = false) => {
      const g = geoRef.current;
      const next = { lat: g.lat ?? null, lng: g.lng ?? null };
      const t = Date.now();
      if (!force && !shouldWritePosition({ last: lastWriteRef.current, next, now: t, distanceFn: haversineMeters })) return;
      lastWriteRef.current = { ...next, at: t };

      setDoc(doc(db, "sessions", sessionId, "members", uid), {
        uid, name: userName, color,
        lat: next.lat,
        lng: next.lng,
        accuracy: g.accuracy ?? null,
        gpsLive: g.status === "live",
        online: true,
        updatedAt: serverTimestamp(),
        expireAt: expiryDate(t),
      }, { merge: true })
        .then(() => { if (!cancelled) setJoined(true); })
        .catch((err) => {
          console.error("Position write failed:", err);
          lastWriteRef.current = null; // retry on the next tick
        });
    };

    writePosition(true);
    const interval = setInterval(writePosition, 2000);

    let native = null;
    if (isNative) {
      import("../native/locationService.js").then((mod) => {
        if (cancelled) return;
        native = mod;
        mod.setReportingContext({ sessionId, uid, name: userName, color });
      });
    }

    return () => {
      cancelled = true;
      clearInterval(interval);
      native?.setReportingContext(null);
    };
  }, [fbStatus, groupOk, sessionId, uid, userName, color]);

  useEffect(() => {
    if (!sessionId || !joined) return undefined;
    return onSnapshot(
      collection(db, "sessions", sessionId, "members"),
      (snap) => setMembers(snap.docs.map((d) => {
        const m = d.data();
        return { ...m, id: m.uid || d.id, isYou: m.uid === uid };
      })),
      (err) => console.error("Members listener error:", err)
    );
  }, [sessionId, joined, uid]);

  const activeMembers = useMemo(
    () => members.filter((m) => m.isYou || isMemberOnline(m, now)),
    [members, now]
  );
  const you = activeMembers.find((m) => m.isYou);

  return { members, activeMembers, you, joined, myColor: you?.color || color };
}
