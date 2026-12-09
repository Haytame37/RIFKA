// Pure group rules, shared by the app and the unit tests (no Firebase imports).
//
// A group is a document sessions/{sessionId}:
//   ownerUid   who created it (can remove members and close the group)
//   createdAt  server time of creation
//   expiresAt  createdAt + 24 h: after that nobody can write and the app leaves it
//              (a Firestore TTL policy on this field deletes the document)
//   closed     true once the owner closed it
//   removed    uids the owner removed; they cannot come back

import { toMillis } from "./presence.js";

export const GROUP_LIFETIME_MS = 24 * 60 * 60_000;

/**
 * Can `uid` be in this group right now?
 * @returns {"ok"|"missing"|"closed"|"expired"|"removed"}
 */
export function groupStatus(group, uid, now = Date.now()) {
  if (!group) return "missing";
  if (group.closed) return "closed";
  const expiresAt = toMillis(group.expiresAt);
  if (expiresAt != null && now >= expiresAt) return "expired";
  if (uid && Array.isArray(group.removed) && group.removed.includes(uid)) return "removed";
  return "ok";
}

export const GROUP_STATUS_MESSAGES = {
  missing: "Ce groupe n'existe pas. Vérifiez le code d'invitation.",
  closed: "Ce groupe a été fermé par son créateur.",
  expired: "Ce groupe a expiré (les groupes durent 24 h). Créez-en un nouveau.",
  removed: "Vous avez été retiré de ce groupe par son créateur.",
};
