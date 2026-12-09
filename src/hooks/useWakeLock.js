import { useEffect, useState } from "react";

/**
 * Keeps the screen on while `enabled` (Screen Wake Lock API, where supported).
 * The browser releases the lock when the tab is hidden; it is taken again when the
 * tab comes back. Returns whether the screen is currently held on.
 */
export function useWakeLock(enabled) {
  const [active, setActive] = useState(false);

  useEffect(() => {
    if (!enabled || !("wakeLock" in navigator)) return undefined;
    let sentinel = null;
    let cancelled = false;

    const acquire = async () => {
      if (document.visibilityState !== "visible" || sentinel) return;
      try {
        sentinel = await navigator.wakeLock.request("screen");
        if (cancelled) { sentinel.release(); return; }
        setActive(true);
        sentinel.addEventListener("release", () => { sentinel = null; setActive(false); });
      } catch {
        setActive(false); // low battery mode, or not allowed: the notice explains
      }
    };

    acquire();
    document.addEventListener("visibilitychange", acquire);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", acquire);
      sentinel?.release().catch(() => {});
    };
  }, [enabled]);

  return active;
}
