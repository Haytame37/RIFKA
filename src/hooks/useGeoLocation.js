import { useState, useEffect } from "react";
import { isNative } from "../lib/platform.js";

/**
 * Live device position.
 * Returns { lat, lng, accuracy, status } where
 * status is 'waiting' | 'live' | 'denied' | 'unavailable'.
 *
 * In the browser this uses navigator.geolocation (foreground only). In the Android
 * app it uses the background-location watcher, which keeps sharing when the app is
 * closed or the screen is locked. `enabled: false` waits (e.g. for the user's
 * consent, or while sharing is paused) without asking for any permission.
 */
export function useGeoLocation({ enabled = true, highAccuracy = true, retry = 0 } = {}) {
  const [geo, setGeo] = useState({ lat: null, lng: null, accuracy: null, status: "waiting" });

  useEffect(() => {
    if (!enabled) return undefined;

    if (isNative) {
      let cancelled = false;
      let service = null;
      import("../native/locationService.js").then((mod) => {
        if (cancelled) return;
        service = mod;
        mod.startSharing({
          onLocation: ({ lat, lng, accuracy }) => setGeo({ lat, lng, accuracy, status: "live" }),
          onError: (err) => {
            console.warn("GPS error:", err);
            setGeo((g) => ({ ...g, status: err?.code === "NOT_AUTHORIZED" ? "denied" : "unavailable" }));
          },
        });
      });
      return () => {
        cancelled = true;
        service?.stopSharing();
      };
    }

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
      // Pedestrian navigation in narrow streets needs the GPS chip, not Wi-Fi/cell
      // estimates; battery saver accepts the coarser, cheaper fix.
      { enableHighAccuracy: highAccuracy, timeout: 20000, maximumAge: highAccuracy ? 5000 : 30000 }
    );

    return () => navigator.geolocation.clearWatch(watchId);
  }, [enabled, highAccuracy, retry]);

  return geo;
}
