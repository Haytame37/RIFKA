# RIFQA — رفقاء · COMPANIONS

> *A group that never loses each other — even where GPS can't follow.*

RIFQA is a real-time group companion app built for the dense, GPS-denied alleys of the Moroccan medina. It combines live Firestore synchronization, real device GPS, and a Bluetooth proximity radar to keep travel groups connected where satellite signals fail.

---

## Live Features

### 🗺️ GPS Mode — Real Map
- Integrates **Leaflet.js + OpenStreetMap** to display a real, interactive street map
- Each group member's position is tracked via `navigator.geolocation.watchPosition` and synced to **Firebase Firestore** in real-time
- All group members appear as colored markers on the live map, updating every ~1.4 seconds
- Falls back gracefully to a simulated wander if GPS is unavailable

### 🧭 Medina Mode — Proximity Radar
- Switches to an astrolabe-style radar when entering GPS-denied zones (dense medina walls)
- Shows **relative bearing and distance** from your position to each group member
- When real GPS is active, distances are calculated using the **Haversine formula** (real meters)
- Range rings represent ~200m, ~450m, and ~640m

### 📍 Smart Rendezvous
- "Suggest a meeting point" computes the geographic centroid of the group
- Recommends the **nearest real, named landmark** (Kasbah des Oudayas, Tour Hassan, Chellah, Rue des Consuls) — a place everyone can find without a GPS pin

### 🚨 Regroup Alert
- One-tap **REGROUP!** button instantly pushes a full-screen alert to all connected devices via Firestore
- Auto-dismisses after 6 seconds

### 📲 Session Sharing
- **QR code** generated on-device for any session code — no external API key needed
- Shareable URL: `https://rifka-demo.web.app/?s=YOUR-CODE`
- New members scan the QR → enter their name → appear on the map instantly

---

## Architecture

```
RIFQA/
├── App.jsx              # Root: join flow → main app
├── JoinScreen.jsx       # Onboarding: name + session code
├── rifqa_mvp.jsx        # Main component: Firebase, GPS, state
├── RealMap.jsx          # Leaflet map (OpenStreetMap tiles)
├── RegroupBanner.jsx    # Full-screen regroup alert overlay
├── QRModal.jsx          # QR code + shareable link modal
├── useGeoLocation.js    # GPS hook + Rabat bounding box utils
└── firebase.js          # Firebase config + exports
```

**Stack:**
- **Frontend:** React 18 + Vite
- **Map:** Leaflet.js + OpenStreetMap (no API key)
- **Backend:** Firebase Firestore (real-time) + Firebase Auth (anonymous)
- **Hosting:** Firebase Hosting (HTTPS, required for GPS on mobile)
- **Icons:** Lucide React

---

## Firebase Data Model

```
sessions/{sessionId}/
  members/{uid}         # Each connected user's position + status
    ├── name, color, isBot
    ├── x, y            # 0-100 grid position
    ├── lat, lng        # Real GPS coordinates (if available)
    ├── gpsLive         # true if real GPS is active
    ├── angle, distance # For medina radar mode
    └── online, updatedAt

  meta/regroup          # Global alert document
    ├── active          # true = alert firing
    ├── triggeredByName
    └── triggeredAt
```

---

## Running Locally

```bash
npm install
npm run dev
# → http://localhost:5173
```

## Deploying to Firebase Hosting

```bash
npm run build
firebase deploy
# → https://rifka-demo.web.app
```

> **Note:** Real GPS (`navigator.geolocation`) requires **HTTPS**. Always test on the deployed URL for full mobile functionality.

---

## Firestore Security Rules

```javascript
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /sessions/{sessionId}/members/{memberId} {
      allow read, write: if request.auth != null;
    }
    match /sessions/{sessionId}/meta/{doc} {
      allow read, write: if request.auth != null;
    }
  }
}
```

---

*Built for Summer School 26 · Rabat, Morocco*
