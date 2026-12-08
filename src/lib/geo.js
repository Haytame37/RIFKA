// Pure geographic helpers. No React, no Firebase: these are unit-tested in tests/geo.test.js.

const EARTH_RADIUS_M = 6371000;
const toRad = (deg) => (deg * Math.PI) / 180;
const toDeg = (rad) => (rad * 180) / Math.PI;

export function isValidCoord(lat, lng) {
  return (
    Number.isFinite(lat) && Number.isFinite(lng) &&
    lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180
  );
}

/** Great-circle distance in metres (haversine). */
export function haversineMeters(lat1, lng1, lat2, lng2) {
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return EARTH_RADIUS_M * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function haversineKm(lat1, lng1, lat2, lng2) {
  return haversineMeters(lat1, lng1, lat2, lng2) / 1000;
}

/** Initial bearing from point 1 to point 2, in degrees (-180..180, 0 = north). */
export function bearingDeg(lat1, lng1, lat2, lng2) {
  const dLng = toRad(lng2 - lng1);
  const y = Math.sin(dLng) * Math.cos(toRad(lat2));
  const x =
    Math.cos(toRad(lat1)) * Math.sin(toRad(lat2)) -
    Math.sin(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.cos(dLng);
  return toDeg(Math.atan2(y, x));
}

/** Arithmetic mean of the points. Minimises the sum of SQUARED distances. */
export function centroid(points) {
  if (!points.length) return null;
  const lat = points.reduce((s, p) => s + p.lat, 0) / points.length;
  const lng = points.reduce((s, p) => s + p.lng, 0) / points.length;
  return { lat, lng };
}

/**
 * Geometric median (Weiszfeld's algorithm): the point that minimises the SUM of
 * straight-line distances to every member, i.e. the fairest meeting point when
 * everyone walks. Computed on a local equirectangular projection, which is
 * accurate to well under a metre at group scale (a few km).
 */
export function geometricMedian(points, { maxIter = 200, epsilonM = 0.05 } = {}) {
  if (!points.length) return null;
  if (points.length <= 2) return centroid(points);

  const origin = centroid(points);
  const kx = EARTH_RADIUS_M * Math.cos(toRad(origin.lat)) * (Math.PI / 180);
  const ky = EARTH_RADIUS_M * (Math.PI / 180);
  const xy = points.map((p) => ({ x: (p.lng - origin.lng) * kx, y: (p.lat - origin.lat) * ky }));

  let cx = 0;
  let cy = 0;
  for (let i = 0; i < maxIter; i++) {
    let numX = 0, numY = 0, den = 0;
    for (const p of xy) {
      const d = Math.hypot(p.x - cx, p.y - cy);
      if (d < 1e-9) continue; // sitting on a member: skip it this iteration
      numX += p.x / d;
      numY += p.y / d;
      den += 1 / d;
    }
    if (den === 0) break;
    const nx = numX / den;
    const ny = numY / den;
    const moved = Math.hypot(nx - cx, ny - cy);
    cx = nx;
    cy = ny;
    if (moved < epsilonM) break;
  }
  return { lat: origin.lat + cy / ky, lng: origin.lng + cx / kx };
}

/** Sum of straight-line distances from `target` to every point, in metres. */
export function totalDistanceMeters(points, target) {
  return points.reduce((s, p) => s + haversineMeters(p.lat, p.lng, target.lat, target.lng), 0);
}
