// Map tiles, place search and place names. Every external map service is configured
// here, from environment variables, so the owner can switch providers without
// touching components. No API key is written in the source.

const env = import.meta.env;

// ── Tiles ──────────────────────────────────────────────────────────────────────
// Default: OpenStreetMap's own servers. Their usage policy allows light use only, so
// production should set VITE_TILE_URL to a provider (MapTiler, Stadia, …) whose key
// is restricted to your domain in that provider's dashboard.

export const TILE_LAYERS = {
  street: {
    url: env.VITE_TILE_URL || "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
    attribution: env.VITE_TILE_ATTRIBUTION ||
      '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    maxZoom: 19,
  },
  satellite: {
    url: env.VITE_SATELLITE_TILE_URL ||
      "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
    attribution: env.VITE_SATELLITE_TILE_ATTRIBUTION || "Imagery © Esri, Maxar, Earthstar Geographics",
    maxZoom: 19,
  },
};

// ── Geocoding (Nominatim-compatible API) ───────────────────────────────────────
// Nominatim's policy: at most 1 request/second, identify the application, cache
// results. Browsers cannot set User-Agent, so the app identifies itself with the
// `email` parameter (VITE_GEOCODER_EMAIL) plus the page's Referer.

export const GEOCODER_URL = (env.VITE_GEOCODER_URL || "https://nominatim.openstreetmap.org").replace(/\/$/, "");
const GEOCODER_EMAIL = env.VITE_GEOCODER_EMAIL || "";
export const SEARCH_MIN_CHARS = 3;
export const SEARCH_DEBOUNCE_MS = 500;
const MIN_INTERVAL_MS = 1100;

const cache = new Map();
let lastRequestAt = 0;

/** Waits so that two geocoder requests are never less than ~1 s apart. */
async function throttle(now = () => Date.now(), sleep = (ms) => new Promise((r) => setTimeout(r, ms))) {
  const wait = lastRequestAt + MIN_INTERVAL_MS - now();
  lastRequestAt = Math.max(now(), lastRequestAt + MIN_INTERVAL_MS);
  if (wait > 0) await sleep(wait);
}

async function geocoder(path, params, { fetchImpl = fetch, signal } = {}) {
  const query = new URLSearchParams({ format: "json", "accept-language": "fr", ...params });
  if (GEOCODER_EMAIL) query.set("email", GEOCODER_EMAIL);
  const url = `${GEOCODER_URL}/${path}?${query}`;
  if (cache.has(url)) return cache.get(url);

  await throttle();
  const res = await fetchImpl(url, { signal });
  if (!res.ok) throw new Error(`Geocoder ${res.status}`);
  const data = await res.json();
  if (cache.size > 200) cache.delete(cache.keys().next().value);
  cache.set(url, data);
  return data;
}

/** Place search. Returns [] for queries shorter than SEARCH_MIN_CHARS. */
export async function searchPlaces(text, options) {
  const q = (text || "").trim();
  if (q.length < SEARCH_MIN_CHARS) return [];
  const results = await geocoder("search", { q, limit: "5" }, options);
  return (Array.isArray(results) ? results : []).map((item) => ({
    lat: parseFloat(item.lat),
    lng: parseFloat(item.lon),
    name: item.display_name?.split(",").slice(0, 3).join(",") || item.display_name,
    displayName: item.display_name,
  }));
}

/** Short human name for a coordinate (street, landmark…), or null. */
export async function reverseGeocode(lat, lng, { zoom = 18, ...options } = {}) {
  try {
    const data = await geocoder("reverse", {
      lat: String(lat), lon: String(lng), zoom: String(zoom), addressdetails: "1", namedetails: "1",
    }, options);
    const addr = data.address || {};
    const poi = data.name
      || addr.amenity || addr.leisure || addr.sport || addr.building || addr.tourism || addr.historic
      || addr.university || addr.school || addr.college;
    const isRoad = ["road", "residential", "secondary"].includes(data.type) || data.category === "highway";
    if (poi && !isRoad) {
      const area = addr.suburb || addr.neighbourhood || addr.road;
      return area && !poi.includes(area) ? `${poi}, ${area}` : poi;
    }
    return data.display_name?.split(",").slice(0, 2).join(",") || data.display_name || null;
  } catch {
    return null;
  }
}

// ── Points of interest (Overpass API) ──────────────────────────────────────────

const OVERPASS_URL = env.VITE_OVERPASS_URL || "https://overpass-api.de/api/interpreter";

/** Name of the most relevant named place within 50 m (stadium, café, monument…), or null. */
export async function nearbyPlaceName(lat, lng, { fetchImpl = fetch } = {}) {
  const around = `(around:50,${lat},${lng})`;
  const query = `[out:json][timeout:6];(
    way["name"]["sport"]${around}; way["name"]["leisure"]${around}; way["name"]["amenity"]${around};
    way["name"]["building"]${around}; way["name"]["tourism"]${around}; way["name"]["historic"]${around};
    node["name"]["amenity"]${around}; node["name"]["sport"]${around}; node["name"]["leisure"]${around};
  ); out center 1;`;
  try {
    const res = await fetchImpl(OVERPASS_URL, {
      method: "POST",
      body: `data=${encodeURIComponent(query)}`,
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
    });
    if (!res.ok) return null;
    const { elements = [] } = await res.json();
    const priority = (el) => (el.tags?.sport ? 0 : el.tags?.leisure ? 1 : el.tags?.amenity ? 2 : el.tags?.building ? 3 : 4);
    const best = [...elements].sort((a, b) => priority(a) - priority(b))[0];
    return best?.tags?.["name:fr"] || best?.tags?.name || null;
  } catch {
    return null;
  }
}

/** For tests only. */
export function _resetMapsCache() {
  cache.clear();
  lastRequestAt = 0;
}
