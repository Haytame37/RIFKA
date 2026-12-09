// Android app only (loaded with a dynamic import, never in the web bundle).
//
// Location sharing that keeps running when the app is in the background or the screen
// is locked. Android only allows this through a *foreground service*, which shows a
// permanent notification ("RIFQA partage votre position") for as long as the user is in
// a group. Leaving the group removes the watcher, which stops the service and the
// notification.
//
// While the app is backgrounded, each location fix is handled right here, outside
// React: the position is written and the group's alerts are polled through the
// Firestore REST API over native HTTP (see firestoreRest.js), and new alerts are shown
// as system notifications with sound and vibration.

import { registerPlugin } from "@capacitor/core";
import { App } from "@capacitor/app";
import { LocalNotifications } from "@capacitor/local-notifications";
import { mergeDoc, getDocs } from "./firestoreRest.js";
import { haversineMeters } from "../lib/geo.js";
import { expiryDate, isFreshEvent, shouldWritePosition, SHARING_MODES } from "../lib/presence.js";

const BackgroundGeolocation = registerPlugin("BackgroundGeolocation");

// ── App state ──────────────────────────────────────────────────────────────────

let appActive = true;
App.addListener("appStateChange", ({ isActive }) => {
  appActive = isActive;
}).catch((err) => console.warn("App state listener unavailable:", err));
export const isAppActive = () => appActive;

// ── Notifications ──────────────────────────────────────────────────────────────

const ALERT_CHANNEL = "rifqa-alerts";
let channelReady = null;
const notified = new Set();
let nextNotificationId = 1;

function ensureChannel() {
  channelReady ??= LocalNotifications.createChannel({
    id: ALERT_CHANNEL,
    name: "Alertes du groupe",
    description: "Regroupements urgents et pings de votre groupe",
    importance: 5, // heads-up, sound, vibration
    visibility: 1, // shown on the lock screen
    vibration: true,
  }).catch(() => {});
  return channelReady;
}

/** POST_NOTIFICATIONS (Android 13+): needed for alerts and for the sharing notification. */
export async function requestNotificationPermission() {
  try {
    const { display } = await LocalNotifications.checkPermissions();
    if (display !== "granted") await LocalNotifications.requestPermissions();
  } catch {
    // older Android: granted at install time
  }
}

/** Shows a system notification once per event key (both the live listener and the
 *  background poller may see the same alert). */
export async function notifyOnce(key, title, body) {
  if (notified.has(key)) return;
  notified.add(key);
  await ensureChannel();
  await LocalNotifications.schedule({
    notifications: [{
      id: nextNotificationId++,
      title,
      body,
      channelId: ALERT_CHANNEL,
      smallIcon: "ic_stat_rifqa",
      iconColor: "#4F46E5",
    }],
  }).catch((err) => console.warn("Notification failed:", err));
}

// ── Background reporter ────────────────────────────────────────────────────────

let ctx = null; // { sessionId, uid, name, color }
let lastWrite = null;
let busy = false;

/** Who we are and which group we report to; null to stop reporting. */
export function setReportingContext(next) {
  ctx = next;
  lastWrite = null;
}

async function reportInBackground(loc) {
  if (!ctx || busy) return;
  const now = Date.now();
  const next = { lat: loc.latitude, lng: loc.longitude };
  const { heartbeatMs, minMoveMeters } = SHARING_MODES[ctx.mode] || SHARING_MODES.normal;
  if (!shouldWritePosition({ last: lastWrite, next, now, distanceFn: haversineMeters, heartbeatMs, minMoveMeters })) return;

  const { sessionId, uid, name, color, mode } = ctx;
  busy = true;
  lastWrite = { ...next, at: now };
  try {
    await mergeDoc(`sessions/${sessionId}/members/${uid}`, {
      uid, name, color,
      lat: next.lat,
      lng: next.lng,
      accuracy: Math.round(loc.accuracy ?? 0),
      gpsLive: true,
      online: true,
      saver: mode === "saver",
      expiresAt: expiryDate(now),
    }, "updatedAt");

    // Piggy-back on the heartbeat to check the group's alerts (≤ 15 s latency)
    const regroupPath = `sessions/${sessionId}/meta/regroup`;
    const pingPath = `sessions/${sessionId}/meta/ping`;
    const meta = await getDocs([regroupPath, pingPath]);

    const r = meta[regroupPath];
    if (r?.active && r.id && r.triggeredBy !== uid && isFreshEvent(r.triggeredAt ?? r.id)) {
      notifyOnce(`regroup:${r.id}`, "🚨 RIFQA — REGROUPEMENT URGENT",
        `${r.triggeredByName} demande le rassemblement immédiat du groupe !`);
    }
    const p = meta[pingPath];
    if (p?.to === uid && p.pingId && isFreshEvent(p.ts)) {
      notifyOnce(`ping:${p.pingId}`, "🔔 RIFQA — NOUVEAU PING", `${p.from} cherche à vous joindre !`);
    }
  } catch (err) {
    console.warn("Background report failed:", err);
    lastWrite = null; // retry on the next fix
  } finally {
    busy = false;
  }
}

// ── Watcher ────────────────────────────────────────────────────────────────────

let watcherPromise = null;

/**
 * Starts the location watcher (and the foreground service). `onLocation` receives
 * { lat, lng, accuracy } in the foreground and the background; `onError` receives
 * { code } where code "NOT_AUTHORIZED" means the permission was refused.
 */
export function startSharing({ onLocation, onError }) {
  watcherPromise ??= BackgroundGeolocation.addWatcher(
    {
      backgroundTitle: "RIFQA partage votre position",
      backgroundMessage: "Visible par votre groupe jusqu'à ce que vous le quittiez.",
      requestPermissions: true,
      stale: false,
      distanceFilter: 0, // fixes every second: the heartbeat also needs them when standing still
    },
    (loc, err) => {
      if (err) {
        onError?.(err);
        return;
      }
      onLocation?.({ lat: loc.latitude, lng: loc.longitude, accuracy: Math.round(loc.accuracy ?? 0) });
      if (!appActive) reportInBackground(loc);
    }
  );
  return watcherPromise;
}

export async function stopSharing() {
  setReportingContext(null);
  const pending = watcherPromise;
  watcherPromise = null;
  if (!pending) return;
  try {
    const id = await pending;
    await BackgroundGeolocation.removeWatcher({ id });
  } catch {
    // watcher never started
  }
}

export function openAppSettings() {
  return BackgroundGeolocation.openSettings();
}
