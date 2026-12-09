import { describe, expect, it } from "vitest";
import {
  createSessionId, formatSessionCode, isValidSessionId, normalizeSessionCode, randomToken,
} from "../src/lib/session.js";

const ALPHABET = /^[abcdefghijkmnpqrstuvwxyz23456789]+$/; // no 0, o, 1, l

describe("group codes", () => {
  it("are 10 characters from the unambiguous alphabet", () => {
    for (let i = 0; i < 1000; i++) {
      const id = createSessionId();
      expect(id).toHaveLength(10);
      expect(id).toMatch(ALPHABET);
      expect(isValidSessionId(id)).toBe(true);
    }
  });

  it("never contain the user's name (the generator does not take one)", () => {
    expect(createSessionId.length).toBe(0);
    expect(createSessionId("Haytame")).not.toMatch(/haytame/);
  });

  it("are unique over 10,000 samples", () => {
    const ids = new Set(Array.from({ length: 10_000 }, () => createSessionId()));
    expect(ids.size).toBe(10_000);
  });

  it("use every letter of the alphabet (no bias towards a few characters)", () => {
    const seen = new Set(Array.from({ length: 2000 }, () => createSessionId()).join(""));
    expect(seen.size).toBe(32);
  });

  it("come from the injected crypto source", () => {
    const fake = { getRandomValues: (a) => a.fill(0) };
    expect(randomToken(4, fake)).toBe("aaaa");
  });

  it("are displayed in groups of four", () => {
    expect(formatSessionCode("k7m2q9xw4c")).toBe("K7M2-Q9XW-4C");
    expect(formatSessionCode("dc-10-mcgyh")).toBe("DC-10-MCGYH"); // older ids unchanged
  });
});

describe("normalizeSessionCode", () => {
  it("accepts a pasted invite link", () => {
    expect(normalizeSessionCode("https://rifka-demo.web.app/?s=k7m2q9xw4c")).toBe("k7m2q9xw4c");
  });

  it("accepts the displayed form, any case, with spaces", () => {
    expect(normalizeSessionCode(" K7M2-Q9XW-4C ")).toBe("k7m2q9xw4c");
    expect(normalizeSessionCode("k7m2 q9xw 4c")).toBe("k7m2q9xw4c");
  });

  it("keeps older ids with dashes as they are", () => {
    expect(normalizeSessionCode("DC-10-MCGYH")).toBe("dc-10-mcgyh");
  });

  it("produces ids the validator rejects when they contain path characters", () => {
    expect(isValidSessionId(normalizeSessionCode("../../etc"))).toBe(false);
    expect(isValidSessionId("a/b")).toBe(false);
    expect(isValidSessionId("x".repeat(65))).toBe(false);
    expect(isValidSessionId("")).toBe(false);
  });
});
