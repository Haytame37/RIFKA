import { describe, expect, it } from "vitest";
import { fromFields, fromValue, toValue } from "../src/native/firestoreValues.js";

describe("Firestore REST value encoding (Android background sync)", () => {
  it("encodes the member position fields", () => {
    expect(toValue(34.0213)).toEqual({ doubleValue: 34.0213 });
    expect(toValue(12)).toEqual({ integerValue: "12" });
    expect(toValue(true)).toEqual({ booleanValue: true });
    expect(toValue("Haytame")).toEqual({ stringValue: "Haytame" });
    expect(toValue(null)).toEqual({ nullValue: null });
    expect(toValue(new Date(Date.UTC(2026, 11, 8)))).toEqual({ timestampValue: "2026-12-08T00:00:00.000Z" });
  });

  it("rejects values the rules would not accept anyway", () => {
    expect(() => toValue({ nested: true })).toThrow();
  });

  it("decodes a regroup alert document", () => {
    const fields = {
      id: { integerValue: "1765190000000" },
      active: { booleanValue: true },
      triggeredBy: { stringValue: "uid-1" },
      triggeredByName: { stringValue: "Imane" },
      triggeredAt: { timestampValue: "2026-12-08T10:00:00Z" },
    };
    expect(fromFields(fields)).toEqual({
      id: 1765190000000,
      active: true,
      triggeredBy: "uid-1",
      triggeredByName: "Imane",
      triggeredAt: Date.parse("2026-12-08T10:00:00Z"),
    });
  });

  it("round-trips numbers, strings and booleans", () => {
    for (const v of [0, -6.83, 42, "x", false, null]) expect(fromValue(toValue(v))).toEqual(v);
  });
});
