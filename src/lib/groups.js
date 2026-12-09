// Group (session) operations against Firestore. Access rules: firestore.rules.

import {
  db, doc, getDoc, setDoc, updateDoc, deleteDoc, collection, getDocs, query, where,
  serverTimestamp, arrayUnion, writeBatch,
} from "../config/firebase.js";
import { createSessionId } from "./session.js";
import { GROUP_LIFETIME_MS, GROUP_STATUS_MESSAGES, groupStatus } from "./groupRules.js";

export class GroupError extends Error {
  constructor(status) {
    super(GROUP_STATUS_MESSAGES[status] || "Groupe indisponible.");
    this.status = status;
  }
}

const groupRef = (sessionId) => doc(db, "sessions", sessionId);

/** Creates a new group owned by `uid` and returns its id. */
export async function createGroup(uid) {
  const sessionId = createSessionId();
  await setDoc(groupRef(sessionId), {
    ownerUid: uid,
    createdAt: serverTimestamp(),
    expiresAt: new Date(Date.now() + GROUP_LIFETIME_MS),
    closed: false,
    removed: [],
  });
  return sessionId;
}

/** Throws a GroupError unless `uid` may join `sessionId` now. Creates nothing. */
export async function assertJoinable(sessionId, uid) {
  const snap = await getDoc(groupRef(sessionId));
  const status = groupStatus(snap.exists() ? snap.data() : null, uid);
  if (status !== "ok") throw new GroupError(status);
  return snap.data();
}

/** Owner only: removes a member for good (they cannot rejoin). */
export async function removeMember(sessionId, uid) {
  await updateDoc(groupRef(sessionId), { removed: arrayUnion(uid) });
  await deleteDoc(doc(db, "sessions", sessionId, "members", uid));
}

async function deleteAll(refs) {
  // Batches are limited to 500 operations
  for (let i = 0; i < refs.length; i += 450) {
    const batch = writeBatch(db);
    refs.slice(i, i + 450).forEach((r) => batch.delete(r));
    await batch.commit();
  }
}

/**
 * Owner only: closes the group (every member's app leaves it) and deletes all of
 * its data. The small group document stays, marked closed, so the invite link
 * says "closed" instead of "does not exist"; TTL removes it at expiresAt.
 */
export async function closeGroup(sessionId) {
  await updateDoc(groupRef(sessionId), { closed: true });
  const sub = (name) => getDocs(collection(db, "sessions", sessionId, name));
  const [messages, meta, members] = await Promise.all([sub("messages"), sub("meta"), sub("members")]);
  await deleteAll([...messages.docs, ...meta.docs].map((d) => d.ref));
  await deleteAll(members.docs.map((d) => d.ref)); // last: membership grants the reads above
}

/** "Leave and delete my data": my messages, then my member document. */
export async function deleteMyData(sessionId, uid) {
  const mine = await getDocs(query(collection(db, "sessions", sessionId, "messages"), where("uid", "==", uid)));
  await deleteAll(mine.docs.map((d) => d.ref));
  await deleteDoc(doc(db, "sessions", sessionId, "members", uid));
}
