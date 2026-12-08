import { describe, expect, it } from "vitest";
import {
  createSessionId, isValidSessionId, normalizeSessionCode, randomToken, slugify,
} from "../src/lib/session.js";

describe("session ids", () => {
  it("are readable, valid and contain a 10-character random token", () => {
    const id = createSessionId("DC 10");
    expect(id).toMatch(/^dc-10-[a-z2-9]{10}$/);
    expect(isValidSessionId(id)).toBe(true);
  });

  it("do not collide across many draws", () => {
    const ids = new Set(Array.from({ length: 5000 }, () => createSessionId("x")));
    expect(ids.size).toBe(5000);
  });

  it("fall back to a generic prefix for names with no usable characters", () => {
    expect(createSessionId("رفقاء")).toMatch(/^group-/);
    expect(createSessionId("")).toMatch(/^group-/);
  });

  it("strip accents and symbols from the prefix", () => {
    expect(slugify("Équipe Médina #1!")).toBe("equipe-medina-1");
  });

  it("uses the injected crypto source", () => {
    const fake = { getRandomValues: (a) => a.fill(0) };
    expect(randomToken(4, fake)).toBe("aaaa");
  });
});

describe("normalizeSessionCode", () => {
  it("accepts a pasted invite link", () => {
    expect(normalizeSessionCode("https://rifka-demo.web.app/?s=dc-10-mcgyh")).toBe("dc-10-mcgyh");
  });

  it("lower-cases and trims a typed code", () => {
    expect(normalizeSessionCode("  DC-10-MCGYH ")).toBe("dc-10-mcgyh");
  });

  it("produces ids the validator rejects when they contain path characters", () => {
    expect(isValidSessionId(normalizeSessionCode("../../etc"))).toBe(false);
    expect(isValidSessionId("a/b")).toBe(false);
  });
});
