import { describe, expect, it } from "vitest";
import {
  EVENT_TTL_MS, HEARTBEAT_MS, STALE_AFTER_MS, isFreshEvent, isMemberOnline, shouldWritePosition, toMillis,
} from "../src/lib/presence.js";
import { haversineMeters } from "../src/lib/geo.js";

const NOW = 1_800_000_000_000;
const ts = (ms) => ({ toMillis: () => ms }); // Firestore Timestamp stand-in

describe("isMemberOnline", () => {
  it("is online with a recent heartbeat", () => {
    expect(isMemberOnline({ online: true, updatedAt: ts(NOW - 5_000) }, NOW)).toBe(true);
  });

  it("goes offline when the heartbeat is stale (closed tab, lost network)", () => {
    expect(isMemberOnline({ online: true, updatedAt: ts(NOW - STALE_AFTER_MS - 1) }, NOW)).toBe(false);
  });

  it("respects an explicit leave", () => {
    expect(isMemberOnline({ online: false, updatedAt: ts(NOW) }, NOW)).toBe(false);
  });

  it("treats a pending server timestamp as online", () => {
    expect(isMemberOnline({ online: true, updatedAt: null }, NOW)).toBe(true);
  });

  it("keeps the stale window comfortably above the heartbeat", () => {
    expect(STALE_AFTER_MS).toBeGreaterThanOrEqual(HEARTBEAT_MS * 2);
  });
});

describe("isFreshEvent", () => {
  it("ignores regroup alerts and pings older than the TTL", () => {
    expect(isFreshEvent(NOW - 10_000, NOW)).toBe(true);
    expect(isFreshEvent(NOW - EVENT_TTL_MS - 1, NOW)).toBe(false);
    expect(isFreshEvent(undefined, NOW)).toBe(false);
  });
});

describe("toMillis", () => {
  it("accepts timestamps, dates and numbers", () => {
    expect(toMillis(ts(5))).toBe(5);
    expect(toMillis(new Date(7))).toBe(7);
    expect(toMillis(9)).toBe(9);
    expect(toMillis(null)).toBeNull();
  });
});

describe("shouldWritePosition", () => {
  const base = { lat: 34.02, lng: -6.83, at: NOW };
  const call = (next, now) =>
    shouldWritePosition({ last: base, next, now, distanceFn: haversineMeters });

  it("always writes the first position", () => {
    expect(shouldWritePosition({ last: null, next: base, now: NOW, distanceFn: haversineMeters })).toBe(true);
  });

  it("skips writes when standing still", () => {
    expect(call({ lat: 34.02, lng: -6.83 }, NOW + 2_000)).toBe(false);
  });

  it("ignores GPS jitter under 10 m", () => {
    expect(call({ lat: 34.02006, lng: -6.83 }, NOW + 2_000)).toBe(false); // ≈ 6.7 m north
  });

  it("writes after moving 10 m or more", () => {
    expect(call({ lat: 34.0201, lng: -6.83 }, NOW + 2_000)).toBe(true); // ≈ 11 m north
  });

  it("writes a heartbeat even when standing still", () => {
    expect(call({ lat: 34.02, lng: -6.83 }, NOW + HEARTBEAT_MS)).toBe(true);
  });

  it("writes when GPS appears or disappears", () => {
    expect(shouldWritePosition({ last: { lat: null, lng: null, at: NOW }, next: base, now: NOW + 1, distanceFn: haversineMeters })).toBe(true);
  });
});

describe("expiryDate", () => {
  it("is 24 h after the write", async () => {
    const { expiryDate, RETENTION_MS } = await import("../src/lib/presence.js");
    expect(expiryDate(NOW).getTime() - NOW).toBe(RETENTION_MS);
    expect(RETENTION_MS).toBe(24 * 3600 * 1000);
  });
});

describe("memberStatus (greying out and last seen)", async () => {
  const { memberStatus, lastSeenLabel, STALE_AFTER_SAVER_MS, HIDE_AFTER_MS, SHARING_MODES } = await import("../src/lib/presence.js");

  it("is live within 30 s, stale after, hidden after an hour", () => {
    expect(memberStatus({ updatedAt: ts(NOW - 29_000) }, NOW).state).toBe("live");
    expect(memberStatus({ updatedAt: ts(NOW - 31_000) }, NOW).state).toBe("stale");
    expect(memberStatus({ updatedAt: ts(NOW - HIDE_AFTER_MS) }, NOW).state).toBe("hidden");
  });

  it("gives battery-saver members a longer grace period", () => {
    expect(memberStatus({ saver: true, updatedAt: ts(NOW - 60_000) }, NOW).state).toBe("live");
    expect(memberStatus({ saver: true, updatedAt: ts(NOW - STALE_AFTER_SAVER_MS - 1) }, NOW).state).toBe("stale");
    expect(STALE_AFTER_SAVER_MS).toBeGreaterThan(SHARING_MODES.saver.heartbeatMs);
  });

  it("is offline after leaving the page", () => {
    expect(memberStatus({ online: false, updatedAt: ts(NOW - 1000) }, NOW)).toEqual({ state: "offline", lastSeen: NOW - 1000 });
  });

  it("uses the Realtime Database disconnect only if it happened after the last update", () => {
    const m = { updatedAt: ts(NOW - 5000) };
    expect(memberStatus(m, NOW, { online: false, lastChanged: NOW - 2000 }).state).toBe("offline");
    // Android app: the WebView socket dropped, but native writes continued afterwards
    expect(memberStatus(m, NOW, { online: false, lastChanged: NOW - 9000 }).state).toBe("live");
    expect(memberStatus(m, NOW, { online: true, lastChanged: NOW - 2000 }).state).toBe("live");
  });

  it("labels the last update", () => {
    expect(lastSeenLabel(NOW - 10_000, NOW)).toBe("à l'instant");
    expect(lastSeenLabel(NOW - 3 * 60_000, NOW)).toBe("il y a 3 min");
    expect(lastSeenLabel(NOW - 2 * 3600_000, NOW)).toBe("il y a 2 h");
  });
});

describe("battery saver", async () => {
  const { SHARING_MODES } = await import("../src/lib/presence.js");
  it("writes less often and needs more movement", () => {
    const last = { lat: 34.02, lng: -6.83, at: NOW };
    const opts = { last, distanceFn: haversineMeters, ...SHARING_MODES.saver };
    expect(shouldWritePosition({ ...opts, next: { lat: 34.0201, lng: -6.83 }, now: NOW + 2000 })).toBe(false); // 11 m
    expect(shouldWritePosition({ ...opts, next: { lat: 34.0003 + 0.02, lng: -6.83 }, now: NOW + 2000 })).toBe(true); // 33 m
    expect(shouldWritePosition({ ...opts, next: last, now: NOW + 30_000 })).toBe(false);
    expect(shouldWritePosition({ ...opts, next: last, now: NOW + 45_000 })).toBe(true);
  });
});
