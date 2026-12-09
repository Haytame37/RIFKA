import { useEffect, useRef, useState } from "react";
import { auth, db, doc, onAuthStateChanged, onSnapshot, signInAnonymously } from "../config/firebase.js";
import { groupStatus } from "../lib/groupRules.js";

/**
 * Who am I, and may I be in this group?
 * - signs in anonymously only when nobody is signed in (keeps email accounts)
 * - follows the group document (owner, expiry, closed, removed)
 * - ticks a clock every 10 s so expiry and member freshness update without snapshots
 */
export function useSession(sessionId) {
  const uidRef = useRef(null);
  const [uid, setUid] = useState(null);
  const [fbStatus, setFbStatus] = useState("connecting"); // connecting | online | error
  const [group, setGroup] = useState(undefined); // undefined = loading, null = missing
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    return onAuthStateChanged(auth, (user) => {
      if (user) {
        uidRef.current = user.uid;
        setUid(user.uid);
        setFbStatus("online");
      } else {
        signInAnonymously(auth).catch((err) => {
          console.error("Anonymous sign-in failed:", err);
          setFbStatus("error");
        });
      }
    });
  }, []);

  useEffect(() => {
    if (fbStatus !== "online" || !sessionId) return undefined;
    return onSnapshot(
      doc(db, "sessions", sessionId),
      (snap) => setGroup(snap.exists() ? snap.data() : null),
      (err) => {
        console.error("Group listener error:", err);
        setGroup(null);
      }
    );
  }, [fbStatus, sessionId]);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 10_000);
    return () => clearInterval(t);
  }, []);

  const groupState = group === undefined ? "loading" : groupStatus(group, uid, now);

  return {
    uid,
    uidRef,
    fbStatus,
    group,
    groupState,
    groupOk: groupState === "ok",
    isOwner: !!group && !!uid && group.ownerUid === uid,
    now,
  };
}
