// Walking routes, from any OSRM-compatible server set in VITE_ROUTING_URL.
//
// There is deliberately NO routing API key in the app: a key shipped to browsers is
// public. For a keyed provider (GraphHopper, Mapbox…), put it behind a small backend
// function that holds the key and exposes the OSRM response format, and point
// VITE_ROUTING_URL at that function.
//
// Default: the FOSSGIS OSRM foot server (routing.openstreetmap.de). The usual
// router.project-osrm.org demo only has a car profile. Public servers allow light use
// only (about 1 request per second).

const ROUTING_URL = (import.meta.env.VITE_ROUTING_URL || "https://routing.openstreetmap.de/routed-foot").replace(/\/$/, "");
const TIMEOUT_MS = 6000;

/** Parses an OSRM /route response into { latLngs, distM, durMin } or null. */
export function parseOsrmRoute(json) {
  const route = json?.routes?.[0];
  if (!route?.geometry?.coordinates?.length) return null;
  return {
    latLngs: route.geometry.coordinates.map(([lng, lat]) => [lat, lng]),
    distM: Math.round(route.distance),
    durMin: Math.max(1, Math.round(route.duration / 60)),
  };
}

/** Returns { latLngs, distM, durMin } or null when the routing service did not answer. */
export async function fetchWalkingRoute(from, to, { fetchImpl = fetch } = {}) {
  const url = `${ROUTING_URL}/route/v1/foot/${from.lng},${from.lat};${to.lng},${to.lat}?overview=full&geometries=geojson&alternatives=false`;
  try {
    const res = await fetchImpl(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!res.ok) return null;
    return parseOsrmRoute(await res.json());
  } catch {
    return null;
  }
}
