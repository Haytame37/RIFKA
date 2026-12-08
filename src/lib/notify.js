// System notifications.
//
// Browser: `new Notification()` throws "Illegal constructor" on Chrome for Android,
// so notifications go through the service worker registration. They only reach users
// whose tab is still alive.
//
// Android app: native local notifications. Combined with the background location
// service (src/native/locationService.js), alerts also reach a phone in a pocket.

import { isNative } from "./platform.js";

let registrationPromise = null;

export function registerServiceWorker() {
  if (isNative || !("serviceWorker" in navigator) || !import.meta.env.PROD) return null;
  registrationPromise ??= navigator.serviceWorker.register("/sw.js").catch((err) => {
    console.warn("Service worker registration failed:", err);
    return null;
  });
  return registrationPromise;
}

export async function requestNotificationPermission() {
  if (isNative) {
    const { requestNotificationPermission: requestNative } = await import("../native/locationService.js");
    return requestNative();
  }
  if (!("Notification" in window) || Notification.permission !== "default") return;
  Notification.requestPermission().catch(() => {});
}

/**
 * @param {string} title
 * @param {{ body?: string, key?: string, tag?: string } & NotificationOptions} options
 *   `key` identifies the event so the same alert is never shown twice.
 */
export async function notify(title, options = {}) {
  if (isNative) {
    const native = await import("../native/locationService.js");
    // In the foreground the in-app modal/toast is enough
    if (native.isAppActive()) return;
    return native.notifyOnce(options.key ?? `${options.tag}:${Date.now()}`, title, options.body ?? "");
  }

  if (!("Notification" in window) || Notification.permission !== "granted") return;
  const { key: _key, ...rest } = options;
  const opts = { icon: "/icons/icon-192.png", badge: "/icons/icon-192.png", ...rest };
  try {
    const reg = await (registrationPromise ?? navigator.serviceWorker?.getRegistration?.());
    if (reg?.showNotification) {
      await reg.showNotification(title, opts);
      return;
    }
    new Notification(title, opts);
  } catch {
    // Notifications are a best-effort extra; the in-app modal/toast always shows.
  }
}
