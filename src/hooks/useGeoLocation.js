import { useState, useEffect } from "react";

/**
 * Live device position.
 * Returns { lat, lng, accuracy, status } where
 * status is 'waiting' | 'live' | 'denied' | 'unavailable'.
 */
export function useGeoLocation() {
  const [geo, setGeo] = useState({ lat: null, lng: null, accuracy: null, status: "waiting" });

  useEffect(() => {
    if (!("geolocation" in navigator)) {
      setGeo((g) => ({ ...g, status: "unavailable" }));
      return undefined;
    }

    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        const { latitude: lat, longitude: lng, accuracy } = pos.coords;
        setGeo({ lat, lng, accuracy: Math.round(accuracy), status: "live" });
      },
      (err) => {
        // A timeout (code 3) is transient: the watch keeps running, so keep the last fix.
        if (err.code === 3) return;
        console.warn("GPS error:", err.message);
        setGeo((g) => ({ ...g, status: err.code === 1 ? "denied" : "unavailable" }));
      },
      // Pedestrian navigation in narrow streets needs the GPS chip, not Wi-Fi/cell estimates.
      { enableHighAccuracy: true, timeout: 20000, maximumAge: 5000 }
    );

    return () => navigator.geolocation.clearWatch(watchId);
  }, []);

  return geo;
}
