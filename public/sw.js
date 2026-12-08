// RIFQA service worker.
// Purpose: show system notifications on Android (where `new Notification()` is not
// allowed) and bring the app to the front when one is tapped. It deliberately does
// NOT cache the app: a stale cached build of a live-location app is worse than none.

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((windows) => {
      const open = windows.find((w) => new URL(w.url).origin === self.location.origin);
      return open ? open.focus() : self.clients.openWindow("/");
    })
  );
});
