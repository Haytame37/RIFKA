import { describe, expect, it } from "vitest";
import {
  bearingDeg, centroid, geometricMedian, haversineMeters, isValidCoord, totalDistanceMeters,
} from "../src/lib/geo.js";

// Real landmarks in Rabat, used as fixtures
const HASSAN_TOWER = { lat: 34.0240, lng: -6.8228 };
const OUDAYAS = { lat: 34.0313, lng: -6.8361 };

describe("haversineMeters", () => {
  it("is zero for the same point", () => {
    expect(haversineMeters(34, -6.8, 34, -6.8)).toBe(0);
  });

  it("matches a known distance (Tour Hassan to Kasbah des Oudayas ≈ 1.46 km)", () => {
    const d = haversineMeters(HASSAN_TOWER.lat, HASSAN_TOWER.lng, OUDAYAS.lat, OUDAYAS.lng);
    expect(d).toBeGreaterThan(1400);
    expect(d).toBeLessThan(1520);
  });

  it("is symmetric", () => {
    const ab = haversineMeters(HASSAN_TOWER.lat, HASSAN_TOWER.lng, OUDAYAS.lat, OUDAYAS.lng);
    const ba = haversineMeters(OUDAYAS.lat, OUDAYAS.lng, HASSAN_TOWER.lat, HASSAN_TOWER.lng);
    expect(ab).toBeCloseTo(ba, 6);
  });

  it("handles points that are 0° latitude or longitude", () => {
    // 1° of longitude on the equator ≈ 111.2 km. The old helper treated 0 as "missing".
    expect(haversineMeters(0, 0, 0, 1)).toBeCloseTo(111195, -2);
  });
});

describe("bearingDeg", () => {
  it("points north, east, south and west", () => {
    expect(bearingDeg(0, 0, 1, 0)).toBeCloseTo(0, 5);
    expect(bearingDeg(0, 0, 0, 1)).toBeCloseTo(90, 5);
    expect(Math.abs(bearingDeg(1, 0, 0, 0))).toBeCloseTo(180, 5);
    expect(bearingDeg(0, 1, 0, 0)).toBeCloseTo(-90, 5);
  });
});

describe("meeting point", () => {
  const group = [
    { lat: 34.0200, lng: -6.8300 },
    { lat: 34.0202, lng: -6.8302 },
    { lat: 34.0201, lng: -6.8299 },
    { lat: 34.0300, lng: -6.8200 }, // one member far away
  ];

  it("centroid is the plain average", () => {
    const c = centroid(group);
    expect(c.lat).toBeCloseTo((34.02 + 34.0202 + 34.0201 + 34.03) / 4, 10);
  });

  it("geometric median minimises total walking distance better than the centroid", () => {
    const median = geometricMedian(group);
    const mean = centroid(group);
    expect(totalDistanceMeters(group, median)).toBeLessThan(totalDistanceMeters(group, mean));
  });

  it("geometric median is not dragged towards the outlier", () => {
    const median = geometricMedian(group);
    const nearCluster = haversineMeters(median.lat, median.lng, 34.0201, -6.83);
    expect(nearCluster).toBeLessThan(60);
  });

  it("returns null for no points and the midpoint for two", () => {
    expect(geometricMedian([])).toBeNull();
    const mid = geometricMedian([{ lat: 0, lng: 0 }, { lat: 0, lng: 2 }]);
    expect(mid).toEqual({ lat: 0, lng: 1 });
  });
});

describe("isValidCoord", () => {
  it("rejects out-of-range and non-numeric values", () => {
    expect(isValidCoord(34, -6.8)).toBe(true);
    expect(isValidCoord(91, 0)).toBe(false);
    expect(isValidCoord(0, 181)).toBe(false);
    expect(isValidCoord(null, 0)).toBe(false);
    expect(isValidCoord(NaN, 0)).toBe(false);
  });
});
