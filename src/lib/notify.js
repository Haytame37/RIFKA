// System notifications.
//
// `new Notification()` throws "Illegal constructor" on Chrome for Android, where most
// users of a walking app are. Showing the notification through the service worker
// registration works on both mobile and desktop. This only reaches users whose tab is
// still alive (open or recently backgrounded); waking a locked phone needs real push
// (Firebase Cloud Messaging + a Cloud Function), which is on the roadmap.

let registrationPromise = null;

export function registerServiceWorker() {
  if (!("serviceWorker" in navigator) || !import.meta.env.PROD) return null;
  registrationPromise ??= navigator.serviceWorker.register("/sw.js").catch((err) => {
    console.warn("Service worker registration failed:", err);
    return null;
  });
  return registrationPromise;
}

export function requestNotificationPermission() {
  if (!("Notification" in window) || Notification.permission !== "default") return;
  Notification.requestPermission().catch(() => {});
}

export async function notify(title, options = {}) {
  if (!("Notification" in window) || Notification.permission !== "granted") return;
  const opts = { icon: "/icons/icon-192.png", badge: "/icons/icon-192.png", ...options };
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
