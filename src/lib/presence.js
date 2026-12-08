// Presence and event freshness rules, shared by the app and the tests.

/** A member is shown as online if they wrote a heartbeat within this window. */
export const HEARTBEAT_MS = 15_000;
export const STALE_AFTER_MS = 45_000;

/**
 * Positions and chat messages carry `expireAt`; a Firestore TTL policy on that
 * field deletes them automatically (see README > Data retention).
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

export function isMemberOnline(member, now = Date.now()) {
  if (!member || member.online === false) return false;
  const ts = toMillis(member.updatedAt);
  // A pending server timestamp is null locally: that write is happening right now.
  if (ts == null) return true;
  return now - ts < STALE_AFTER_MS;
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
export function shouldWritePosition({ last, next, now, minMoveMeters = 10, distanceFn }) {
  if (!last) return true;
  if (now - last.at >= HEARTBEAT_MS) return true;
  if (next.lat == null || last.lat == null) return next.lat !== last.lat;
  return distanceFn(last.lat, last.lng, next.lat, next.lng) >= minMoveMeters;
}
