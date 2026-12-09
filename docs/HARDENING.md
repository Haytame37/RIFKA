# Production hardening report

Date: 9 December 2026. Branch `chore/production-ready`, on top of `main` (`508a7eff`).
This report checks every item of the review prompt ("make RIFKA (RIFQA)
production-ready", steps 1 to 7) against the code.

Legend: ✅ done and verified here · 🟡 done, verified only in CI or on a phone ·
↪️ done differently (reason given) · 👤 manual step for the owner.

Nothing was deployed. No API key, secret or console setting was created, rotated or
changed. No command touched the production Firebase project.

## Commits

| Step | Commit |
|---|---|
| Earlier work (audit, Android, pre-launch QA) | `3b6766c0`, `4088f716`, `9ddff3d7` |
| 1 + 2: rules, group documents, codes, owner actions | `163e2f53` |
| 3: tiles, geocoding, routing behind env, no keys | `094019b8` |
| 4: hooks split (5 small commits) + README | `3b0b57c4`, `315901af`, `105454fb`, `8f72ad3f`, `acb0b0ad` |
| 5: presence, battery saver, offline shell, wake lock | `28a64639` |
| 6: consent, pause, leave-and-delete, claims, TTL | `45c1d62f` |
| 7: error states, Sentry, App Check, e-mails, lazy, RTL, component tests | `f63f135e` |

Steps 1 and 2 share one commit because the group document (step 2) changes the
rules (step 1). The first three commits predate this prompt and mix several items.

## Step 1: Firestore rules + tests

| Item | Status |
|---|---|
| Deny by default; signed-in required (anonymous OK) | ✅ `firestore.rules` |
| `isMember(sid)` via `exists()`; first member create allowed | ✅ |
| members: own uid only, `hasOnly` keys, lat/lng ranges or null, name 1–30, colour, `online` bool; read members only; delete own (+ owner) | ✅ |
| messages: members read; create own uid, text 1–500, type user/system, `ts == request.time`; no update; delete own (step 6) or owner | ✅ |
| meta: members only; regroup `triggeredBy` and ping `fromUid` = caller | ✅ client sends `fromUid` |
| No list/read of the sessions collection | ✅ `list: false`; single `get` allowed (needed to check an invite code) |
| Emulator tests for every listed case | 🟡 31 cases in `tests/firestore.rules.test.js`. **The Firestore emulator cannot be downloaded in the sandbox**, so they run in CI (job *Firestore security rules*). They import and fail only on "emulator not found" locally. |
| `database.rules.json` | ✅ kept and used for the optional presence (step 5), auth required, own entry only, 4 tests |

## Step 2: group codes and honest sign-in

| Item | Status |
|---|---|
| `crypto.getRandomValues`, 10 chars, no 0/O/1/l, no name in the code | ✅ `src/lib/session.js` (named `session.js`, not `sessionCode.js`) |
| No "empty code creates a group" fallback; join needs an existing code | ✅ `assertJoinable` before any write; rules also refuse members in a missing group |
| Code format validated (also `?s=`) against path injection | ✅ |
| `signInAnonymously` failure → error, stop | ✅ join screen and group screen ("Hors ligne", no writes) |
| Owner: `ownerUid` on `sessions/{sid}`, remove member, close group (deletes data) | ✅ rules + UI (two-tap confirm) |
| `createdAt`, `expiresAt` (24 h) enforced in client | ✅ and in rules |
| Unit test: length, alphabet, uniqueness over 10,000 | ✅ `tests/session.test.js` |
| Invalid / unknown code shows an error and creates nothing | ✅ component test (mocked Firebase) · 🟡 E2E with emulators |

## Step 3: tiles, geocoding, routing

| Item | Status |
|---|---|
| No `mt0.google.com`; tiles from `VITE_TILE_URL` with attribution | ✅ |
| `src/lib/maps.js`: 500 ms debounce, ≥ 3 chars, memory cache, identification (`email` param; browsers cannot set User-Agent), `VITE_GEOCODER_URL` | ✅ + 1 req/s throttle |
| `src/lib/routing.js` from `VITE_ROUTING_URL`, no key | ✅ GraphHopper client removed |
| Grep acceptance | ✅ `grep -rnE "mt0\.google\|AIza\|[?&]key=" src` → only `src/config/firebase.js` (web config) and the Firebase token refresh using that same config. The prompt's literal `key=` also matches React `key={…}` props, hence `[?&]key=`. |
| Map renders in `npm run dev` | ✅ checked with a scratch page in the dev server: map, 2 markers, OSM tile requests, attribution, an HTML-injection name shown as text (tiles themselves are blocked by the sandbox network) |

## Step 4: hygiene

| Item | Status |
|---|---|
| Delete `src/deprecated/`, `dist/`, `.firebase/`; ignore them | ✅ |
| Firebase config via `VITE_FIREBASE_*` + `.env.example` | ↪️ env first, with the public rifka-demo values as defaults so a clean clone still builds. Allowed by the grep acceptance. |
| README: files, setup, emulators, tests, deploy, honest privacy | ✅ |
| CI: install, build, rules tests under emulator, lint | ✅ + unit/component, E2E, Android APK |
| ESLint | ✅ 0 errors, 0 warnings |
| Split `MainApp.jsx` into `useSession`, `usePresence`, `useChat`, `useRegroup` | ✅ + `useMeetingPoint`; 5 small commits; MainApp 860 → ~600 lines (the new step 5–7 UI went back into it) |
| Ask whether the deployed site is built from this repo | 👤 question below |

## Step 5: presence and background

| Item | Status |
|---|---|
| RTDB `onDisconnect` presence + rules + emulator test | ✅ code, rules · 🟡 tests in CI. **Off unless `VITE_FIREBASE_DATABASE_URL` is set** (the URL of the project's database is not in the repo). The heartbeat remains the fallback. |
| "Last seen", grey after 30 s instead of fake live positions | ✅ unit-tested; 🟡 E2E (phone loses network → greyed) |
| Write only on movement or every 10–15 s; battery saver | ✅ 10 m / 15 s; saver 25 m / 45 s + coarse GPS |
| Manifest, icons, service worker caching the app shell; no SPA rewrite for manifest / sw | ✅ E2E: opens offline after a first visit; files served with their own type |
| "Keep the screen on" notice + Wake Lock | ✅ website only (the Android app keeps sharing) |
| Do NOT build the native wrapper; write `docs/native-plan.md` | ↪️ the owner explicitly asked for the Android app before this prompt, so phase 1 already exists. `docs/native-plan.md` documents it and the remaining phases (FCM push via a Cloud Function on `meta/regroup`, iOS) with risks. |

## Step 6: privacy and consent

| Item | Status |
|---|---|
| Consent screen before the first location write, 4 languages, stored locally | ✅ web + app; component tests incl. axe |
| "Stop sharing" and "Leave group and delete my data" | ✅ pause button; leave deletes own messages + member doc (rules allow authors to delete their messages) |
| Reword untrue claims, 4 languages | ✅ plus others found: "0 données conservées", "sessions éphémères", "zéro tracking en arrière-plan", "< 4 s", "barycentre" |
| Privacy policy, marked as draft for legal review | ✅ `public/privacy.html` (draft notice in the source; visible `[À COMPLÉTER]` contact) |
| TTL field `expiresAt` on sessions and members; client cleanup on leave | ✅ also messages and meta; 👤 console/gcloud step |

## Step 7: quality

| Item | Status |
|---|---|
| User-visible error states (offline, send failure, GPS denied, reconnect) | ✅ remaining empty `catch` blocks are commented best-effort cases (page unloading, audio, share sheet dismissed) |
| Sentry behind env, off by default | ✅ `VITE_SENTRY_DSN`, loaded only if set, no PII |
| App Check behind `VITE_APPCHECK_SITE_KEY`, debug token | ✅ website; Android needs Play Integrity first (documented) |
| Email verification and password reset | ✅ component-tested |
| Lazy map / radar / chat; < 300 KB gzip initial | ✅ see sizes below |
| RTL for Arabic, accessibility basics | ✅ `dir="rtl"`, mirrored arrows, untranslated strings fixed; labels, contrast, focus, reduced motion (axe 0 serious) |
| Component tests for the join flow and message input | ✅ 9 + 6 (+ 6 consent) |
| `npm audit --omit=dev` | ✅ 0 vulnerabilities |

## Test results (this sandbox)

| Suite | Result |
|---|---|
| ESLint | 0 errors, 0 warnings |
| Unit + component (Vitest) | **81 / 81** |
| E2E UI, offline, legal, accessibility (Playwright, Pixel 7, production build) | **21 / 21** |
| Firestore rules (31) + Realtime Database rules (4) | not runnable here, CI |
| E2E real-time with the emulators (17) | not runnable here, CI |
| Android APK build | not runnable here, CI |

## Bundle size (gzip)

| | Before (repo `main`) | After |
|---|---|---|
| Landing page, initial JS | 353 KB (one bundle for everything) | **112 KB** (app 29 + React 43 + animations 40) |
| Opening the group screen adds | (already loaded) | ~260 KB: Firebase 178, map 43, screen 32, helpers 7 |
| Radar / chat | in the bundle | 1.4 KB / 2.4 KB, on first use |

## Manual steps for the owner, in order

1. **Push the branch and open a pull request**; wait for every CI job to be green (rules, E2E, APK). Do not merge a red run.
2. **Review `firestore.rules` and `database.rules.json`**, then deploy them yourself with the hosting: `firebase deploy --only hosting,firestore:rules` (+ `database` if you use the Realtime Database presence). Deploy rules and hosting together: older app versions are not compatible with the new rules (they write no group document).
3. **Existing data**: groups created before this version have no group document and will be refused. Delete the old `sessions` collection after deploying (Firestore console).
4. **TTL policies** on `expiresAt` for the `members`, `messages`, `meta` and `sessions` collection groups (README › Data retention).
5. **Restrict the Firebase web API key** in Google Cloud Console › Credentials. Restricting it by domain, as the prompt suggests, would break the Android app (it calls from `https://localhost` and from native HTTP without a referrer). Restrict it **by API** (Identity Toolkit, Token Service, Cloud Firestore, Realtime Database) instead, or create a separate Android-restricted key for the app.
6. **App Check**: create a reCAPTCHA v3 key, set `VITE_APPCHECK_SITE_KEY`, watch the metrics, and only then enforce for Firestore. Do not enforce before the Android app uses Play Integrity (`docs/native-plan.md`).
7. **Revoke the exposed GraphHopper key** (it is in the git history and in the deployed bundle). The app no longer uses it; for paid routing, put the key in a backend function and point `VITE_ROUTING_URL` at it.
8. **Choose a paid tile provider** (and geocoder/routing sized for your traffic), restrict its key by domain, and set `VITE_TILE_URL` (+ attribution), `VITE_GEOCODER_URL`, `VITE_GEOCODER_EMAIL`, `VITE_ROUTING_URL`.
9. **Optional**: `VITE_FIREBASE_DATABASE_URL` (instant offline), `VITE_SENTRY_DSN` (crash reports).
10. **Review the privacy policy and terms** with legal advice (law 09-08; GDPR for EU users), fill in the contact e-mail, check whether a CNDP declaration is needed.
11. **Test on two real phones** (docs/ANDROID.md checklist), including a Xiaomi or Samsung.

## Not verified here, and questions

- Not verified: rules tests, real-time E2E and the APK (CI only); background location and notifications on a real phone; real map tiles (network blocked in the sandbox).
- **Was https://rifka-demo.web.app built from this repository?** The review says the deployed bundle calls GraphHopper with code not in `src/`. In `main` (`508a7eff`) that code *is* in `MapView.jsx`, so the deployed build probably matches `main`, but only you can confirm. If it was built from other local code, commit that first so it can be compared instead of overwritten.
- **Are real people already using the live site?** If yes, their positions are currently readable by anyone (open rules): deploy step 2 above as soon as the CI is green, and tell them their old groups will stop working.
- **Which Realtime Database URL**, if you want instant presence.
