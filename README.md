<a id="readme-top"></a>

<div align="center">

[![CI][ci-shield]][ci-url]
[![Live demo][live-shield]][live-url]
[![Android APK][android-shield]][android-url]
[![Languages][lang-shield]](#usage)

</div>

<br />
<div align="center">
  <a href="https://rifka-demo.web.app">
    <img src="public/icons/icon-512.png" alt="RIFQA logo" width="96">
  </a>

  <h3 align="center">RIFQA · رفقاء · Companions</h3>

  <p align="center">
    <b>Never lose your group in a crowd again.</b>
    <br />
    Real-time group navigation for medinas, stadiums, festivals and trips:
    live positions, one shared meeting point, walking routes, a one-tap regroup alert and a group chat.
    <br />
    Built at Summer School 26 · Rabat, Morocco
    <br />
    <br />
    <a href="https://rifka-demo.web.app"><strong>Open the live demo »</strong></a>
    <br />
    <br />
    <a href="https://github.com/Haytame37/RIFKA/issues/new?template=bug-report.md">Report a bug</a>
    &middot;
    <a href="https://github.com/Haytame37/RIFKA/issues/new?template=feature-request.md">Request a feature</a>
  </p>
</div>

<details>
  <summary>Table of contents</summary>
  <ol>
    <li><a href="#about-the-project">About the project</a>
      <ul>
        <li><a href="#features">Features</a></li>
        <li><a href="#built-with">Built with</a></li>
      </ul>
    </li>
    <li><a href="#getting-started">Getting started</a></li>
    <li><a href="#usage">Usage</a></li>
    <li><a href="#architecture">Architecture</a></li>
    <li><a href="#security--privacy">Security & privacy</a></li>
    <li><a href="#android-app">Android app</a></li>
    <li><a href="#tests--ci">Tests & CI</a></li>
    <li><a href="#deployment">Deployment</a></li>
    <li><a href="#roadmap">Roadmap</a></li>
    <li><a href="#contributing">Contributing</a></li>
    <li><a href="#license">License</a></li>
    <li><a href="#team">Team</a></li>
  </ol>
</details>

## About the project

<div align="center">
  <img src="docs/screenshots/landing-desktop.webp" alt="RIFQA landing page with a live group radar" width="800">
</div>

<br />

In a medina, a stadium or a festival, groups split up in minutes and phone calls don't help: nobody can describe where they are. RIFQA turns a group into a live map. One person creates a group, shares a link or a QR code, and everyone who opens it appears on the same map in real time. No app store, no account required.

<div align="center">
  <img src="docs/screenshots/join-mobile.webp" alt="Joining a group from an invite link" width="260">
  &nbsp;&nbsp;
  <img src="docs/screenshots/landing-mobile-dark.webp" alt="Landing page in dark mode on a phone" width="260">
</div>

### Features

- **Live group map**: every member on an OpenStreetMap / satellite map with an accuracy circle, updated within seconds of moving.
- **Shared meeting point (RDV)**: pick it on the map, search a place, or let RIFQA compute it.
- **Fairest meeting point**: the *geometric median* of the group (Weiszfeld's algorithm), the spot that minimises the **total distance** everyone walks. A plain average would minimise squared distances and get pulled towards whoever is furthest away.
- **Walking routes** for each member to the meeting point (any OSRM-compatible foot router, no key in the app).
- **Regroup alert**: a full-screen alarm with sound and vibration on every member's phone.
- **Ping** a single member, who gets a sound, a vibration and a system notification.
- **Stray detection**: a warning when someone is more than 200 m away.
- **Radar view**: bearing and distance to each member, for orientation when the map is too busy.
- **Group chat** with quick replies (*J'arrive*, *Attends*, *Arrivé*…).
- **Invite by link or QR code**, join as a guest or with an account.
- **Android app** that keeps sharing your position with the app closed or the screen locked, and rings for regroup alerts with the phone in your pocket ([details](docs/ANDROID.md)).
- **4 languages** on the landing and sign-in pages (FR, EN, ES, AR), light and dark themes, can be added to the home screen (web app manifest).

### Built with

- [React 18](https://react.dev) + [Vite 5](https://vitejs.dev)
- [Capacitor 9](https://capacitorjs.com) for the Android app, with background geolocation, local notifications and native share
- [Firebase](https://firebase.google.com): Firestore (real-time sync), Authentication (anonymous + email), Hosting
- [Leaflet](https://leafletjs.com) with [OpenStreetMap](https://www.openstreetmap.org) and Esri World Imagery tiles
- [OSRM](https://project-osrm.org) for walking routes, [Nominatim](https://nominatim.org) and [Overpass](https://overpass-api.de) for place search and names
- [Framer Motion](https://www.framer.com/motion/), [Lucide](https://lucide.dev) icons
- [Vitest](https://vitest.dev), [ESLint](https://eslint.org), [@firebase/rules-unit-testing](https://firebase.google.com/docs/rules/unit-tests), GitHub Actions

<p align="right">(<a href="#readme-top">back to top</a>)</p>

## Getting started

### Prerequisites

- Node.js 24 (see `.nvmrc`; the Capacitor CLI requires it)
- Java 11+ only if you want to run the security-rules tests locally

### Installation

```bash
git clone https://github.com/Haytame37/RIFKA.git
cd RIFKA
npm ci
cp .env.example .env.local   # optional: tile, geocoder and routing providers
npm run dev
```

Open http://localhost:5173. Geolocation needs HTTPS or `localhost`; to test on a phone, deploy a preview or use a tunnel.

### Configuration

Everything works with no configuration (public OSM/Nominatim/OSRM servers, rifka-demo project). For production, copy `.env.example` to `.env.local` and set the providers: tiles (`VITE_TILE_URL`), geocoder (`VITE_GEOCODER_URL`, `VITE_GEOCODER_EMAIL`), routing (`VITE_ROUTING_URL`), and optionally App Check, Sentry and the Realtime Database presence. No secret ever goes in a `VITE_*` variable.

### Local Firebase emulators

Tests never touch the real project. `npm run test:rules` and `npm run test:e2e` start the Auth + Firestore emulators themselves (Java 21 required). To click around against emulators by hand:

```bash
npx firebase emulators:start --only auth,firestore --project demo-rifka
VITE_USE_EMULATORS=true VITE_FIREBASE_PROJECT_ID=demo-rifka npm run dev
```

| Script | What it does |
|---|---|
| `npm run dev` | Development server |
| `npm run lint` | ESLint (React + hooks rules) |
| `npm test` | Unit tests (geometry, presence, session ids, HTML escaping) |
| `npm run test:rules` | Firestore security-rules tests in the emulator |
| `npm run test:e2e:ui` | Playwright UI + accessibility tests (no backend) |
| `npm run test:e2e` | All end-to-end tests, incl. 3-phone real-time scenarios (Firebase emulators) |
| `npm run test:all` | Everything above |
| `npm run check` | Lint + tests + production build |
| `npm run deploy` | `check`, then deploy hosting and Firestore rules |
| `npm run android:sync` | Build the web app and copy it into the Android project |
| `npm run android:apk` | Build a debug APK (needs JDK 21 + Android SDK) |

<p align="right">(<a href="#readme-top">back to top</a>)</p>

## Usage

1. **Create a group**: *Commencer* → enter a name → *Accéder à la carte*. A group id such as `haytame-k7m2q9xw4c` is created.
2. **Invite**: *Inviter* shows a QR code and a link (`https://rifka-demo.web.app/?s=<group-id>`). Anyone who opens it lands on the join screen with the group pre-filled.
3. **Meet**: *+ RDV* to pick a point, or *RDV Central* for the fairest point. Everyone sees their walking route.
4. **Regroup**: *REGROUP* rings every phone in the group. *Ping* rings one person.
5. **Leave**: *Quitter* removes your position from the group immediately.

<p align="right">(<a href="#readme-top">back to top</a>)</p>

## Architecture

```
RIFKA/
├── public/                 manifest, service worker (notifications), icons
├── src/
│   ├── main.jsx            entry: error boundary + service worker
│   ├── App.jsx             routing between landing, sign-in and the map (lazy-loaded)
│   ├── MainApp.jsx         the group screen: Firestore sync, alerts, meeting point
│   ├── components/
│   │   ├── LandingPage.jsx     marketing page (4 languages, themes)
│   │   ├── JoinScreen.jsx      sign in, sign up, guest join
│   │   ├── MapView.jsx         Leaflet map, markers, routes
│   │   ├── RadarView.jsx       bearing/distance radar
│   │   ├── MemberSheet.jsx     bottom sheet: members, actions, chat tab
│   │   ├── GroupChat.jsx       chat with quick replies
│   │   ├── RDVPickerBar.jsx    meeting-point picker and place search
│   │   ├── InviteModal.jsx     QR code and share link
│   │   └── ErrorBoundary.jsx   crash screen with a way out
│   ├── hooks/
│   │   ├── useSession.js       sign-in, group document (owner, expiry, closed, removed)
│   │   ├── usePresence.js      publish my position, follow members, heartbeat
│   │   ├── useChat.js          last 100 messages, send
│   │   ├── useRegroup.js       REGROUP and ping alerts
│   │   ├── useMeetingPoint.js  the group's meeting point
│   │   └── useGeoLocation.js   live GPS (browser or Android background service)
│   ├── native/             Android only: background location, native HTTP to Firestore, notifications
│   ├── lib/                pure, unit-tested logic
│   │   ├── geo.js              haversine, bearing, geometric median
│   │   ├── presence.js         heartbeat, stale members, event expiry, retention
│   │   ├── session.js          unguessable group ids, invite-link parsing
│   │   ├── maps.js             tiles, place search (debounced, cached), place names
│   │   ├── routing.js          walking routes from VITE_ROUTING_URL (no key in the app)
│   │   ├── html.js             escaping for Leaflet tooltips
│   │   └── notify.js           notifications through the service worker
│   └── config/             Firebase init, translations
├── tests/                  Vitest unit tests + Firestore rules tests
├── android/                Capacitor Android project
├── firestore.rules         security rules
└── .github/workflows/      CI (lint, tests, rules, build) and optional deploy
```

**Data model (Firestore)**

```
sessions/{groupId}                    ownerUid, createdAt, expiresAt (24 h), closed, removed[]
sessions/{groupId}/members/{uid}      name, color, lat, lng, accuracy, online, updatedAt, expiresAt
sessions/{groupId}/meta/meetingPoint  active, lat, lng, name, setBy, setByUid
sessions/{groupId}/meta/regroup       id, active, triggeredBy, triggeredAt
sessions/{groupId}/meta/ping          pingId, to, from, fromUid, ts
sessions/{groupId}/messages/{id}      text, uid, name, color, type, ts, expiresAt
```

**Sync strategy**: each phone checks its position every 2 s and writes only when it moved 10 m or more, plus a heartbeat every 15 s (battery saver: 25 m / 45 s, coarser GPS). A member with no update for 30 s (75 s in battery saver) is greyed out with "vu il y a …" and keeps their last position; after an hour they are no longer listed. Optionally (`VITE_FIREBASE_DATABASE_URL`), a Realtime Database `onDisconnect` marks a member offline the moment their connection drops. On the website, a Screen Wake Lock keeps the screen on and a notice explains that sharing stops when the phone locks; the Android app keeps sharing. Routes are recomputed only when a member moved 25 m (yourself) or 60 m (others), not on every update.

<p align="right">(<a href="#readme-top">back to top</a>)</p>

## Security & privacy

Location is sensitive data, so access is enforced on the server by [`firestore.rules`](firestore.rules), not by the app:

- **Consent first**: before any location is shared, a screen (FR/EN/ES/AR) says what is shared, with whom, for how long and how to stop. Sharing can be **paused** at any time.
- A group is a document with an **owner** and a **24 h lifetime**. Its code has 10 random characters from the Web Crypto API (50 bits), nothing from the user's name. A typed code never creates a group: unknown, closed or expired codes are refused with a clear message.
- Only **signed-in members of a group** can read its positions, chat and alerts. There is no way to list groups or query across them.
- Each user can write **only their own** data, and every write is validated: field whitelist, coordinate ranges, names ≤ 30 characters, messages ≤ 500, colour format, server timestamps, open group.
- The **owner** can remove a member (who cannot come back) and **close** the group, which deletes all its data.
- Member names and place names are **HTML-escaped** before they reach the map.
- Optional: **App Check** (reCAPTCHA v3, `VITE_APPCHECK_SITE_KEY`) and **Sentry** error reports without personal data (`VITE_SENTRY_DSN`). Both are off by default.

**Data retention**: *Quitter et effacer mes données* deletes your position and your messages immediately. Positions, messages, meeting points, alerts and the group itself also carry an `expiresAt` 24 h after their last update, so a Firestore **TTL policy** deletes them automatically. Enable it once per project:

```bash
gcloud firestore fields ttls update expiresAt --collection-group=members  --enable-ttl --project=rifka-demo
gcloud firestore fields ttls update expiresAt --collection-group=messages --enable-ttl --project=rifka-demo
gcloud firestore fields ttls update expiresAt --collection-group=meta     --enable-ttl --project=rifka-demo
gcloud firestore fields ttls update expiresAt --collection-group=sessions --enable-ttl --project=rifka-demo
```

The Firebase web config in `src/config/firebase.js` is public by design: it identifies the project, it does not grant access.

<p align="right">(<a href="#readme-top">back to top</a>)</p>

## Android app

The web app wrapped with Capacitor. On top of the website it keeps sharing your position when the app is closed or the screen is locked (Android foreground service with a permanent notification), and shows regroup and ping alerts as system notifications with sound and vibration. Leaving the group stops everything.

**Get the APK**: GitHub > Actions > *Android APK* > latest run > Artifacts. Signing, App Links and the device test checklist are in [docs/ANDROID.md](docs/ANDROID.md).

<p align="right">(<a href="#readme-top">back to top</a>)</p>

## Tests & CI

- **Unit tests** (`npm test`): geometry (geometric median beats the average), presence and last-seen rules, battery saver, write throttling, group codes (10,000 samples), group status, invite-link parsing, HTML escaping, map/geocoder/routing configuration, Firestore REST encoding.
- **Component tests** (`npm test`, Testing Library + jsdom): the join flow (unknown/invalid codes, offline, sign-up e-mail, password reset), the chat input, the consent screen (with axe).
- **Security-rules tests** (`npm run test:rules`): 31 Firestore cases (signed-out, non-members, cross-group, owner powers, closed/expired/removed groups, validation) and Realtime Database presence rules.
- **End-to-end tests** (`npm run test:e2e`): Playwright on an emulated Pixel 7 against the Firebase emulators. Several phones exercise invite links, consent, stray warning, chat, ping, REGROUP, meeting point, late joiner, owner removal, closing a group, pause, greyed-out members, leave-and-delete, plus axe accessibility scans (WCAG 2.1 AA) and the offline app shell.
- **GitHub Actions** runs lint, unit and component tests, the rules tests and the E2E tests in the emulators, a production build, and builds the Android APK.

Pre-launch report (test results, blockers, costs, Google Play checklist): [LAUNCH.md](LAUNCH.md). Changes: [CHANGELOG.md](CHANGELOG.md).

<p align="right">(<a href="#readme-top">back to top</a>)</p>

## Deployment

Manual:

```bash
npx firebase login
npm run deploy        # lint + tests + build, then hosting + Firestore rules
```

Automatic (optional): `.github/workflows/deploy.yml` deploys after CI passes on `main`. It stays off until you add the `FIREBASE_SERVICE_ACCOUNT` secret and set the repository variable `FIREBASE_DEPLOY=true` (instructions at the top of the file).

**Before real traffic**: set `VITE_TILE_URL`, `VITE_GEOCODER_URL` and `VITE_ROUTING_URL` to providers sized for production (keys restricted in their dashboards; routing keys only behind a backend function). The public OSRM, Nominatim and Overpass servers only allow light use.

<p align="right">(<a href="#readme-top">back to top</a>)</p>

## Roadmap

- [x] Live map, meeting point, walking routes, regroup, ping, chat, radar
- [x] Server-side security rules, data retention, CI
- [x] Android app with background sharing and pocket alerts
- [ ] Publish on Google Play
- [ ] iOS app (needs a Mac and an Apple Developer account)
- [ ] Push notifications for the website (Firebase Cloud Messaging + Cloud Function)
- [ ] Translate the group screen (FR only today) to EN, ES and AR
- [ ] Group owner: remove a member, rotate the invite link
- [ ] Offline map tiles for the medina
- [ ] Firebase App Check to block scripted abuse

See the [open issues](https://github.com/Haytame37/RIFKA/issues) for the full list.

<p align="right">(<a href="#readme-top">back to top</a>)</p>

## Contributing

1. Fork the project and create a branch (`git checkout -b feat/my-feature`)
2. Run `npm run check` before committing
3. Commit with a clear message (`feat: …`, `fix: …`, `docs: …`)
4. Open a pull request: CI must pass

## License

No license has been chosen yet: all rights reserved by the authors until one is added.

## Team

- **Haytame El Atraoui** · [@Haytame37](https://github.com/Haytame37)
- **Imane Mekkaoui**

<p align="right">(<a href="#readme-top">back to top</a>)</p>

[ci-shield]: https://img.shields.io/github/actions/workflow/status/Haytame37/RIFKA/ci.yml?branch=main&style=for-the-badge&label=CI
[ci-url]: https://github.com/Haytame37/RIFKA/actions/workflows/ci.yml
[live-shield]: https://img.shields.io/badge/live-rifka--demo.web.app-4F46E5?style=for-the-badge
[live-url]: https://rifka-demo.web.app
[android-shield]: https://img.shields.io/github/actions/workflow/status/Haytame37/RIFKA/android.yml?branch=main&style=for-the-badge&label=Android%20APK&logo=android
[android-url]: https://github.com/Haytame37/RIFKA/actions/workflows/android.yml
[lang-shield]: https://img.shields.io/badge/languages-FR%20·%20EN%20·%20ES%20·%20AR-10B981?style=for-the-badge
