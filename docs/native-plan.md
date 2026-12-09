# Native app plan (Capacitor)

> Status, 9 December 2026: **phase 1 is built** (the owner asked for the Android app
> before this review asked to wait). Phases 2 and 3 remain. Details of what exists:
> [ANDROID.md](ANDROID.md).

## Why native

On the website, the browser stops the GPS and freezes the page as soon as the phone
locks. The group then sees a frozen dot, and alerts never ring. The web app mitigates
it (Screen Wake Lock + a visible "keep the screen on" notice + greyed "last seen"
members), but only a native app can share position with the screen off.

## Phase 1: Android wrapper with background location (done)

- Capacitor 9 wraps the same React build (`android/`, `capacitor.config.json`).
- `@capacitor-community/background-geolocation` runs an Android **foreground
  service** with a permanent notification while the user is in a group. No
  `ACCESS_BACKGROUND_LOCATION` permission is needed.
- In the background, positions are written through the Firestore REST API over
  native HTTP (`src/native/firestoreRest.js`), because Android throttles the
  WebView's network after ~5 minutes. Same security rules, same ID token.
- Alerts are polled on each heartbeat (≤ 15 s) and shown as local notifications.
- Consent screen before the permission prompts; "Quitter" stops the service.
- CI builds the APK (`.github/workflows/android.yml`).

## Phase 2: real push for alerts (to do)

Polling works only while the foreground service runs (i.e. while sharing). To reach
a member whose app is fully closed, and to stop polling:

1. Add `@capacitor-firebase/messaging`; store each member's FCM token in a new
   `sessions/{sid}/tokens/{uid}` document (rules: write own, read none).
2. Cloud Function (Blaze plan) `onDocumentWritten("sessions/{sid}/meta/regroup")`
   and `.../meta/ping`: read the group's tokens with the Admin SDK and send a
   high-priority data message. Same for the website through a web push service worker.
3. Delete tokens on leave and with the group's TTL.

Risks: the Blaze plan is required for Functions; push tokens are personal data
(privacy policy update); Android 13+ needs POST_NOTIFICATIONS (already requested).

## Phase 3: iOS (to do)

`npx cap add ios`, then the plugin's `Info.plist` keys
(`NSLocationWhenInUseUsageDescription`, `NSLocationAlwaysAndWhenInUseUsageDescription`,
`UIBackgroundModes: location`). Needs a Mac with Xcode and an Apple Developer
account. Apple reviews background location strictly: the consent screen and the
"Quitter" behaviour must be shown in the review notes.

## Risks to keep in mind

- Manufacturer battery savers (Xiaomi, Oppo, Huawei, some Samsung) can kill the
  foreground service: the app documents "Battery > No restrictions".
- Google Play requires the foreground-service declaration (type *location*) with a
  demo video, a privacy policy URL and an account-deletion URL (both exist).
- App Check: when enforcement is turned on, the Android app needs the Play Integrity
  provider (`@capacitor-firebase/app-check`) and the native REST calls must send the
  `X-Firebase-AppCheck` header. Do not enforce before that.
