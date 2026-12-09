import { describe, expect, it } from "vitest";
import { GROUP_LIFETIME_MS, GROUP_STATUS_MESSAGES, groupStatus } from "../src/lib/groupRules.js";

const NOW = 1_800_000_000_000;
const open = { ownerUid: "alice", expiresAt: { toMillis: () => NOW + 1000 }, closed: false, removed: [] };

describe("groupStatus", () => {
  it("is ok for an open group", () => {
    expect(groupStatus(open, "sara", NOW)).toBe("ok");
  });

  it("reports a missing group (unknown invite code)", () => {
    expect(groupStatus(null, "sara", NOW)).toBe("missing");
  });

  it("reports closed, expired and removed", () => {
    expect(groupStatus({ ...open, closed: true }, "sara", NOW)).toBe("closed");
    expect(groupStatus({ ...open, expiresAt: { toMillis: () => NOW } }, "sara", NOW)).toBe("expired");
    expect(groupStatus({ ...open, removed: ["sara"] }, "sara", NOW)).toBe("removed");
    expect(groupStatus({ ...open, removed: ["sara"] }, "alice", NOW)).toBe("ok");
  });

  it("has a user-facing message for every non-ok status", () => {
    for (const s of ["missing", "closed", "expired", "removed"]) expect(GROUP_STATUS_MESSAGES[s]).toBeTruthy();
  });

  it("groups last 24 hours", () => {
    expect(GROUP_LIFETIME_MS).toBe(24 * 3600 * 1000);
  });
});
