import { Capacitor } from "@capacitor/core";

/** True inside the Android/iOS app (Capacitor), false in a browser. */
export const isNative = Capacitor.isNativePlatform();

/** Public web address, used for invite links: inside the app, location.origin is https://localhost. */
export const PUBLIC_APP_URL = (import.meta.env.VITE_PUBLIC_URL || "https://rifka-demo.web.app").replace(/\/$/, "");

export function inviteLink(sessionId) {
  const { hostname, origin } = window.location;
  const local = isNative || hostname === "localhost" || hostname === "127.0.0.1";
  return `${local ? PUBLIC_APP_URL : origin}/?s=${encodeURIComponent(sessionId)}`;
}

/** Legal pages: on the website a normal link, in the app the public site (opens the browser). */
export function publicPageUrl(path) {
  return isNative ? `${PUBLIC_APP_URL}${path}` : path;
}
