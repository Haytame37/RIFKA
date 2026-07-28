# RIFQA — رفقاء · COMPANIONS

> *A group navigation app that keeps companions connected, synchronized, and safe — even in complex, crowded environments.*

RIFQA is a real-time pedestrian group navigation and presence application designed for travel groups, events, and medina explorations. It combines real-time Firebase Firestore synchronization, high-accuracy GPS tracking, pedometer-style radar view, automatic central meeting point calculation (barycenter), pedestrian routing via GraphHopper, and system notifications.

---

## 🌟 Core Features & Enhancements

### 🗺️ Live GPS Map & Pedestrian Routing
- **Interactive OpenStreetMap + Leaflet**: Displays all group members in real-time with customized avatars and colored pulses.
- **Pedestrian Walking Paths (GraphHopper API)**: Calculates exact walking routes for each member to the active group rendezvous point.
- **Stray Member Alert Banner**: Warns the group automatically if any member lags behind (> 200 meters away).

### 📍 Centralized Meeting Point (RDV) & Automatic Barycenter
- **Single Active Group Rendezvous**: Centralized state stored at `sessions/{sessionId}/meta/meetingPoint` ensuring all members sync to one location.
- **Manual Selection**: Select meeting points via interactive map click, location search (Nominatim API), or precise GPS coordinates.
- **⚡ Automatic Central Point (Barycenter / Dijkstra)**: Calculates the geometric center of all active group members to determine the fairest, minimal walking distance location for everyone.

### 💬 Real-Time Group Chat
- **Instant Firestore Messaging**: Synchronized chat room per session (`sessions/{sessionId}/messages`) ordered chronologically.
- **iMessage Dark Aesthetics**: Bubble styling with user avatar colors, names, and exact timestamps.
- **System Event Auto-Messages**: Automatically broadcasts system alerts into the chat for key actions (e.g., *Point de RDV fixé*, *Regroupement urgent*, *Point retiré*).
- **Quick Reply Shortcuts (⚡)**: One-tap predefined status buttons (*👍 OK*, *📍 J'arrive*, *⏳ Attends*, *✅ Arrivé*, etc.) for quick messaging on mobile while walking.

### 🚨 High-Priority Regroup Modal & System Notifications
- **Urgent Regroup Alert (`REGROUP`)**: Triggers an immersive modal with haptic feedback (vibration) and audio cues to gather all group members immediately.
- **Individual Pings**: Send direct visual and sound pings to specific members (`🔔 Ping`).
- **Web / Push Notifications**: Triggers native browser/system notifications so backgrounded or locked devices still receive urgent alerts.

### 🧭 Medina Radar Mode
- **Proximity Radar**: Astrolabe-style relative bearing and distance view using the Haversine formula, ideal for quick visual orientation.

### 📱 Seamless Sharing & Onboarding
- **On-Device QR Code**: Instant QR code generation for scanning via mobile device.
- **Deep Link Join**: Joining via `https://rifka-demo.web.app/?s=SESSION_ID`.

---

## 🏗️ Technical Architecture

```
RIFKA/
├── src/
│   ├── MainApp.jsx             # Main application orchestrator & Firestore sync
│   ├── App.jsx                 # Root component (JoinScreen vs MainApp)
│   ├── components/
│   │   ├── MapView.jsx         # Leaflet map, member markers & GraphHopper walking routes
│   │   ├── RadarView.jsx       # Relative bearing astrolabe radar view
│   │   ├── MemberSheet.jsx     # Bottom drawer drawer with online list, distances & action bar
│   │   ├── RDVPickerBar.jsx    # Top floating bar for location search & automatic barycenter
│   │   ├── RegroupModal.jsx    # Urgent full-screen regroup alert modal
│   │   └── InviteModal.jsx     # QR Code and share link generator modal
│   ├── hooks/
│   │   └── useGeoLocation.js   # Live high-accuracy HTML5 Geolocation hook
│   └── config/
│       └── firebase.js         # Firebase app initialization & exports
```

---

## 🛠️ Stack

- **Frontend:** React 18 + Vite
- **Mapping & Routing:** Leaflet.js, OpenStreetMap, GraphHopper Walking Routing API
- **Real-Time Data:** Firebase Firestore (Realtime listeners & Anonymous Auth)
- **Geocoding & Search:** Nominatim OpenStreetMap API & Overpass API
- **Deployment:** Firebase Hosting (HTTPS required for HTML5 Geolocation API)

---

## 🌐 Live Demo & Deployment

- **Live App URL:** [https://rifka-demo.web.app](https://rifka-demo.web.app)
- **Source Repository:** [https://github.com/Haytame37/RIFKA](https://github.com/Haytame37/RIFKA)

### Deploy Command:
```bash
npm run build
npx firebase deploy --only hosting:rifka-demo
```

---

*Built for Summer School 26 · Rabat, Morocco*
