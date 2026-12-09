import { useEffect, useState } from "react";
import { db, doc, setDoc, onSnapshot, serverTimestamp } from "../config/firebase.js";
import { expiryDate } from "../lib/presence.js";

/** The group's single meeting point (RDV): follow it, set it, clear it. */
export function useMeetingPoint({ sessionId, joined, uid, userName }) {
  const [meetingPoint, setMeetingPointState] = useState(null);

  useEffect(() => {
    if (!sessionId || !joined) return undefined;
    return onSnapshot(
      doc(db, "sessions", sessionId, "meta", "meetingPoint"),
      (snap) => setMeetingPointState(snap.exists() && snap.data()?.active ? snap.data() : null),
      (err) => console.error("Meeting point listener error:", err)
    );
  }, [sessionId, joined]);

  /** Throws on failure. */
  async function setMeetingPoint(place) {
    await setDoc(doc(db, "sessions", sessionId, "meta", "meetingPoint"), {
      active: true,
      lat: place.lat,
      lng: place.lng,
      name: String(place.name ?? place.displayName ?? "Point de RDV").slice(0, 200),
      setBy: userName,
      setByUid: uid,
      updatedAt: serverTimestamp(),
      expiresAt: expiryDate(),
    });
  }

  /** Throws on failure. */
  async function clearMeetingPoint() {
    await setDoc(doc(db, "sessions", sessionId, "meta", "meetingPoint"), { active: false }, { merge: true });
  }

  return { meetingPoint, setMeetingPoint, clearMeetingPoint };
}
