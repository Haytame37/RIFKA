// Walking routes.
//
// 1. GraphHopper (foot profile) when VITE_GRAPHHOPPER_KEY is set. Restrict the key
//    to your domain in the GraphHopper dashboard: any key shipped to a browser is public.
// 2. Fallback: the FOSSGIS OSRM foot server (routing.openstreetmap.de). The usual
//    router.project-osrm.org demo only has a car profile, so it returned driving
//    routes labelled as walking. Public servers allow light use only (about 1 request
//    per second), so production traffic needs your own OSRM/GraphHopper or a paid plan.

const GRAPHHOPPER_KEY = import.meta.env.VITE_GRAPHHOPPER_KEY;
const OSRM_FOOT_URL = import.meta.env.VITE_OSRM_FOOT_URL || "https://routing.openstreetmap.de/routed-foot";
const TIMEOUT_MS = 6000;

async function fromGraphHopper(from, to) {
  if (!GRAPHHOPPER_KEY) return null;
  const params = new URLSearchParams({
    profile: "foot",
    points_encoded: "false",
    locale: "fr",
    key: GRAPHHOPPER_KEY,
  });
  const url = `https://graphhopper.com/api/1/route?point=${from.lat},${from.lng}&point=${to.lat},${to.lng}&${params}`;
  const res = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!res.ok) return null;
  const path = (await res.json()).paths?.[0];
  if (!path) return null;
  return {
    latLngs: path.points.coordinates.map(([lng, lat]) => [lat, lng]),
    distM: Math.round(path.distance),
    durMin: Math.max(1, Math.round(path.time / 60000)),
  };
}

async function fromOsrm(from, to) {
  const url = `${OSRM_FOOT_URL}/route/v1/foot/${from.lng},${from.lat};${to.lng},${to.lat}?overview=full&geometries=geojson&alternatives=false`;
  const res = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!res.ok) return null;
  const route = (await res.json()).routes?.[0];
  if (!route) return null;
  return {
    latLngs: route.geometry.coordinates.map(([lng, lat]) => [lat, lng]),
    distM: Math.round(route.distance),
    durMin: Math.max(1, Math.round(route.duration / 60)),
  };
}

/** Returns { latLngs, distM, durMin } or null when no routing service answered. */
export async function fetchWalkingRoute(from, to) {
  for (const provider of [fromGraphHopper, fromOsrm]) {
    try {
      const route = await provider(from, to);
      if (route) return route;
    } catch {
      // try the next provider
    }
  }
  return null;
}
