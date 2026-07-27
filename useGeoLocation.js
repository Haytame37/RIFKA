import { useState, useEffect, useRef } from "react";

// Rabat medina bounding box
export const MAP_BOUNDS = {
  lat: { min: 34.005, max: 34.045 },
  lng: { min: -6.860, max: -6.805 },
};

export function latLngToXY(lat, lng) {
  const x = ((lng - MAP_BOUNDS.lng.min) / (MAP_BOUNDS.lng.max - MAP_BOUNDS.lng.min)) * 100;
  const y = ((MAP_BOUNDS.lat.max - lat) / (MAP_BOUNDS.lat.max - MAP_BOUNDS.lat.min)) * 100;
  return {
    x: Math.max(2, Math.min(98, parseFloat(x.toFixed(2)))),
    y: Math.max(2, Math.min(98, parseFloat(y.toFixed(2)))),
  };
}

export function xyToLatLng(x, y) {
  return {
    lat: MAP_BOUNDS.lat.max - (y / 100) * (MAP_BOUNDS.lat.max - MAP_BOUNDS.lat.min),
    lng: MAP_BOUNDS.lng.min + (x / 100) * (MAP_BOUNDS.lng.max - MAP_BOUNDS.lng.min),
  };
}

export function haversineKm(lat1, lng1, lat2, lng2) {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function bearingDeg(lat1, lng1, lat2, lng2) {
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const y = Math.sin(dLng) * Math.cos((lat2 * Math.PI) / 180);
  const x =
    Math.cos((lat1 * Math.PI) / 180) * Math.sin((lat2 * Math.PI) / 180) -
    Math.sin((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.cos(dLng);
  return (Math.atan2(y, x) * 180) / Math.PI;
}

/**
 * Returns { lat, lng, x, y, accuracy, status }
 * status: 'waiting' | 'live' | 'denied' | 'unavailable'
 */
export function useGeoLocation() {
  const [geo, setGeo] = useState({ lat: null, lng: null, x: 50, y: 50, accuracy: null, status: "waiting" });
  const watchId = useRef(null);

  useEffect(() => {
    if (!("geolocation" in navigator)) {
      setGeo((g) => ({ ...g, status: "unavailable" }));
      return;
    }

    watchId.current = navigator.geolocation.watchPosition(
      (pos) => {
        const { latitude: lat, longitude: lng, accuracy } = pos.coords;
        const { x, y } = latLngToXY(lat, lng);
        setGeo({ lat, lng, x, y, accuracy: Math.round(accuracy), status: "live" });
      },
      (err) => {
        console.warn("GPS error:", err.message);
        setGeo((g) => ({ ...g, status: err.code === 1 ? "denied" : "unavailable" }));
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 2000 }
    );

    return () => {
      if (watchId.current != null) navigator.geolocation.clearWatch(watchId.current);
    };
  }, []);

  return geo;
}
