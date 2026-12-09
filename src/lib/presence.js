// Presence and event freshness rules, shared by the app and the tests.

/** Sharing modes. Battery saver writes less often and uses coarser GPS. */
export const SHARING_MODES = {
  normal: { heartbeatMs: 15_000, minMoveMeters: 10, highAccuracy: true },
  saver: { heartbeatMs: 45_000, minMoveMeters: 25, highAccuracy: false },
};

/** Default heartbeat (normal mode). */
export const HEARTBEAT_MS = SHARING_MODES.normal.heartbeatMs;

/** No update for this long → the member is greyed out with "last seen". */
export const STALE_AFTER_MS = 30_000;
/** Battery-saver members write every 45 s, so they get a longer grace period. */
export const STALE_AFTER_SAVER_MS = 75_000;
/** Members unseen for this long are no longer listed at all. */
export const HIDE_AFTER_MS = 60 * 60_000;

/**
 * Positions, messages, meeting points and alerts carry `expiresAt`; a Firestore TTL
 * policy on that field deletes them automatically (see README > Data retention).
 */
export const RETENTION_MS = 24 * 60 * 60_000;
export const expiryDate = (now = Date.now()) => new Date(now + RETENTION_MS);

/** Regroup alerts and pings older than this are ignored (e.g. when joining late). */
export const EVENT_TTL_MS = 2 * 60_000;

/** Converts a Firestore Timestamp, a Date, or epoch millis to epoch millis. */
export function toMillis(value) {
  if (value == null) return null;
  if (typeof value === "number") return value;
  if (value instanceof Date) return value.getTime();
  if (typeof value.toMillis === "function") return value.toMillis();
  return null;
}

/**
 * Where a member stands, for display:
 *   live     updated recently
 *   stale    no update for 30 s (75 s in battery saver): grey, "vu il y a …"
 *   offline  left the page, or lost the connection after their last update
 *            (from the optional Realtime Database presence)
 *   hidden   unseen for over an hour: not listed
 *
 * `presence` (optional): { online, lastChanged } from the Realtime Database. A
 * disconnect only counts if it happened AFTER the member's last position update:
 * the Android app keeps writing positions natively while its WebView connection
 * may be cut in the background.
 */
export function memberStatus(member, now = Date.now(), presence = null) {
  if (!member) return { state: "hidden", lastSeen: null };
  const lastSeen = toMillis(member.updatedAt);
  // A pending server timestamp is null locally: that write is happening right now.
  if (lastSeen == null) return { state: "live", lastSeen: now };

  const age = now - lastSeen;
  if (age >= HIDE_AFTER_MS) return { state: "hidden", lastSeen };

  const disconnectedAfterUpdate =
    presence && presence.online === false && toMillis(presence.lastChanged) > lastSeen;
  if (member.online === false || disconnectedAfterUpdate) return { state: "offline", lastSeen };

  const staleAfter = member.saver ? STALE_AFTER_SAVER_MS : STALE_AFTER_MS;
  return { state: age < staleAfter ? "live" : "stale", lastSeen };
}

/** Kept for callers that only need a yes/no. */
export function isMemberOnline(member, now = Date.now(), presence = null) {
  return memberStatus(member, now, presence).state === "live";
}

/** "à l'instant", "il y a 2 min", "il y a 1 h". */
export function lastSeenLabel(lastSeen, now = Date.now()) {
  if (lastSeen == null) return "";
  const s = Math.max(0, Math.round((now - lastSeen) / 1000));
  if (s < 45) return "à l'instant";
  const min = Math.round(s / 60);
  if (min < 60) return `il y a ${min} min`;
  return `il y a ${Math.round(min / 60)} h`;
}

export function isFreshEvent(eventTimeMs, now = Date.now()) {
  if (!Number.isFinite(eventTimeMs)) return false;
  return now - eventTimeMs < EVENT_TTL_MS;
}

/**
 * Decides whether a new position is worth writing: on significant movement, or
 * as a heartbeat. 10 m is finer than GPS noise in a medina and keeps a walking user
 * at ~500 writes/hour instead of 900 (see LAUNCH.md for the cost model).
 */
export function shouldWritePosition({
  last, next, now, distanceFn,
  minMoveMeters = SHARING_MODES.normal.minMoveMeters,
  heartbeatMs = HEARTBEAT_MS,
}) {
  if (!last) return true;
  if (now - last.at >= heartbeatMs) return true;
  if (next.lat == null || last.lat == null) return next.lat !== last.lat; // GPS appeared, or sharing paused
  return distanceFn(last.lat, last.lng, next.lat, next.lng) >= minMoveMeters;
}
