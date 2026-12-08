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
