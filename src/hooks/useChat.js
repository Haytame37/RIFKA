import { useCallback, useEffect, useState } from "react";
import {
  db, collection, addDoc, onSnapshot, query, orderBy, limitToLast, serverTimestamp,
} from "../config/firebase.js";
import { expiryDate } from "../lib/presence.js";

export const MAX_MESSAGE_LENGTH = 500; // also enforced by firestore.rules

/**
 * Group chat: the 100 most recent messages, and a sender.
 * `sendMessage` resolves to true when the message was stored, false otherwise.
 */
export function useChat({ sessionId, joined, uid, userName, color }) {
  const [messages, setMessages] = useState([]);

  useEffect(() => {
    if (!sessionId || !joined) return undefined;
    // limitToLast: the 100 MOST RECENT messages (limit() on an ascending query
    // returned the first 100 ever sent, so new messages stopped appearing)
    const q = query(collection(db, "sessions", sessionId, "messages"), orderBy("ts", "asc"), limitToLast(100));
    return onSnapshot(
      q,
      (snap) => setMessages(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
      (err) => console.error("Chat listener error:", err)
    );
  }, [sessionId, joined]);

  const sendMessage = useCallback(async (rawText, type = "user") => {
    const text = (rawText || "").trim().slice(0, MAX_MESSAGE_LENGTH);
    if (!sessionId || !text || !uid) return false;
    try {
      await addDoc(collection(db, "sessions", sessionId, "messages"), {
        text, uid, name: userName, color, type,
        ts: serverTimestamp(),
        expiresAt: expiryDate(),
      });
      return true;
    } catch (err) {
      console.error("Error sending message:", err);
      return false;
    }
  }, [sessionId, uid, userName, color]);

  return { messages, sendMessage };
}
