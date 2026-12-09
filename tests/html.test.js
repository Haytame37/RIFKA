import { describe, expect, it } from "vitest";
import { escapeHtml, safeColor } from "../src/lib/html.js";

describe("escapeHtml", () => {
  it("neutralises markup in member names shown in map tooltips", () => {
    expect(escapeHtml('<img src=x onerror="alert(1)">')).toBe("&lt;img src=x onerror=&quot;alert(1)&quot;&gt;");
  });

  it("handles null and numbers", () => {
    expect(escapeHtml(null)).toBe("");
    expect(escapeHtml(42)).toBe("42");
  });
});

describe("safeColor", () => {
  it("accepts 6-digit hex colours only", () => {
    expect(safeColor("#6366F1")).toBe("#6366F1");
    expect(safeColor('red;"><script>')).toBe("#94A3B8");
    expect(safeColor(undefined, "#000000")).toBe("#000000");
  });
});
