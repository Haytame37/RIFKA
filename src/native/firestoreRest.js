// Minimal Firestore REST client for the Android app in the background.
//
// After ~5 minutes in the background, Android throttles network requests made from
// the WebView, which is where the Firebase JS SDK runs. Requests made through
// CapacitorHttp go through the native HTTP stack instead and keep working, so while
// the app is backgrounded positions are written and alerts are polled through here.
// The same security rules apply: every request carries the user's Firebase ID token.

import { CapacitorHttp } from "@capacitor/core";
import { auth, firebaseConfig } from "../config/firebase.js";
import { fromFields, toValue } from "./firestoreValues.js";

const BASE = `https://firestore.googleapis.com/v1/projects/${firebaseConfig.projectId}/databases/(default)/documents`;
const DB_PATH = `projects/${firebaseConfig.projectId}/databases/(default)/documents`;

// ── Auth token (refreshed natively too) ────────────────────────────────────────

let cached = { token: null, exp: 0 };

async function idToken() {
  const user = auth.currentUser;
  if (!user) throw new Error("Not signed in");
  if (cached.token && cached.exp - Date.now() > 5 * 60_000) return cached.token;

  const res = await CapacitorHttp.post({
    url: `https://securetoken.googleapis.com/v1/token?key=${firebaseConfig.apiKey}`,
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    data: { grant_type: "refresh_token", refresh_token: user.refreshToken },
  });
  if (res.status !== 200) throw new Error(`Token refresh failed (${res.status})`);
  const body = typeof res.data === "string" ? JSON.parse(res.data) : res.data;
  cached = { token: body.id_token, exp: Date.now() + Number(body.expires_in) * 1000 };
  return cached.token;
}

async function call(method, url, data) {
  const token = await idToken();
  const res = await CapacitorHttp.request({
    method,
    url,
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    data,
  });
  if (res.status < 200 || res.status >= 300) {
    throw new Error(`Firestore REST ${method} failed (${res.status})`);
  }
  return typeof res.data === "string" ? JSON.parse(res.data || "{}") : res.data;
}

// ── Operations ─────────────────────────────────────────────────────────────────

/**
 * Merge `fields` into a document and set `serverTimeField` to the server time,
 * like setDoc(ref, {...fields, [serverTimeField]: serverTimestamp()}, {merge: true}).
 */
export function mergeDoc(path, fields, serverTimeField) {
  return call("POST", `${BASE}:commit`, {
    writes: [{
      update: {
        name: `${DB_PATH}/${path}`,
        fields: Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, toValue(v)])),
      },
      updateMask: { fieldPaths: Object.keys(fields) },
      ...(serverTimeField && {
        updateTransforms: [{ fieldPath: serverTimeField, setToServerValue: "REQUEST_TIME" }],
      }),
    }],
  });
}

/** Reads several documents; returns { [path]: data | null }. */
export async function getDocs(paths) {
  const result = await call("POST", `${BASE}:batchGet`, {
    documents: paths.map((p) => `${DB_PATH}/${p}`),
  });
  const out = Object.fromEntries(paths.map((p) => [p, null]));
  for (const item of Array.isArray(result) ? result : []) {
    if (item.found) {
      const path = item.found.name.slice(DB_PATH.length + 1);
      out[path] = fromFields(item.found.fields);
    }
  }
  return out;
}
