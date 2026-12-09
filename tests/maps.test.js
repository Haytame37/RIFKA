import { beforeEach, describe, expect, it, vi } from "vitest";
import { _resetMapsCache, GEOCODER_URL, SEARCH_DEBOUNCE_MS, SEARCH_MIN_CHARS, TILE_LAYERS, searchPlaces } from "../src/lib/maps.js";
import { parseOsrmRoute, fetchWalkingRoute } from "../src/lib/routing.js";

const okJson = (data) => ({ ok: true, json: async () => data });

describe("map configuration", () => {
  it("uses no Google tiles and always carries an attribution", () => {
    for (const layer of Object.values(TILE_LAYERS)) {
      expect(layer.url).not.toMatch(/google/);
      expect(layer.attribution.length).toBeGreaterThan(5);
    }
  });

  it("follows the geocoder's usage policy: 3+ characters, 500 ms debounce", () => {
    expect(SEARCH_MIN_CHARS).toBe(3);
    expect(SEARCH_DEBOUNCE_MS).toBe(500);
  });
});

describe("searchPlaces", () => {
  beforeEach(() => _resetMapsCache());

  it("does not call the geocoder for short queries", async () => {
    const fetchImpl = vi.fn();
    expect(await searchPlaces("ra", { fetchImpl })).toEqual([]);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("maps results and caches identical queries", async () => {
    const fetchImpl = vi.fn(async () => okJson([{ lat: "34.024", lon: "-6.8228", display_name: "Tour Hassan, Rabat, Maroc, X" }]));
    const first = await searchPlaces("Tour Hassan", { fetchImpl });
    const second = await searchPlaces("Tour Hassan", { fetchImpl });
    expect(first).toEqual([{ lat: 34.024, lng: -6.8228, name: "Tour Hassan, Rabat, Maroc", displayName: "Tour Hassan, Rabat, Maroc, X" }]);
    expect(second).toEqual(first);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(fetchImpl.mock.calls[0][0]).toMatch(new RegExp(`^${GEOCODER_URL}/search\\?`));
  });

  it("surfaces HTTP errors so the UI can say the search is unavailable", async () => {
    const fetchImpl = vi.fn(async () => ({ ok: false, status: 429 }));
    await expect(searchPlaces("Kasbah des Oudayas", { fetchImpl })).rejects.toThrow("429");
  });
});

describe("routing", () => {
  it("parses an OSRM route into lat/lng pairs, metres and minutes", () => {
    const json = { routes: [{ distance: 1462.4, duration: 1050, geometry: { coordinates: [[-6.8228, 34.024], [-6.8361, 34.0313]] } }] };
    expect(parseOsrmRoute(json)).toEqual({ latLngs: [[34.024, -6.8228], [34.0313, -6.8361]], distM: 1462, durMin: 18 });
  });

  it("returns null when there is no route or the service fails", async () => {
    expect(parseOsrmRoute({ routes: [] })).toBeNull();
    expect(await fetchWalkingRoute({ lat: 0, lng: 0 }, { lat: 1, lng: 1 }, { fetchImpl: async () => { throw new Error("offline"); } })).toBeNull();
  });

  it("sends no API key", async () => {
    const fetchImpl = vi.fn(async () => okJson({ routes: [] }));
    await fetchWalkingRoute({ lat: 34, lng: -6.8 }, { lat: 34.01, lng: -6.81 }, { fetchImpl });
    expect(fetchImpl.mock.calls[0][0]).not.toMatch(/key=/);
    expect(fetchImpl.mock.calls[0][0]).toMatch(/\/route\/v1\/foot\//);
  });
});
