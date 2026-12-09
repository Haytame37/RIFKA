import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import {
  db, auth, signInAnonymously, onAuthStateChanged,
  doc, setDoc, addDoc, deleteDoc, onSnapshot, collection, serverTimestamp,
  query, orderBy, limitToLast
} from "./config/firebase.js";
import { useGeoLocation } from "./hooks/useGeoLocation.js";
import { haversineMeters, geometricMedian } from "./lib/geo.js";
import { isMemberOnline, isFreshEvent, shouldWritePosition, toMillis, expiryDate } from "./lib/presence.js";
import { notify, requestNotificationPermission } from "./lib/notify.js";
import { isNative } from "./lib/platform.js";
import { groupStatus, GROUP_STATUS_MESSAGES } from "./lib/groupRules.js";
import { removeMember, closeGroup } from "./lib/groups.js";
import LocationConsent, { hasLocationConsent, saveLocationConsent } from "./components/LocationConsent.jsx";
import MapView from "./components/MapView.jsx";
import RadarView from "./components/RadarView.jsx";
import MemberSheet from "./components/MemberSheet.jsx";
import InviteModal from "./components/InviteModal.jsx";
import RDVPickerBar from "./components/RDVPickerBar.jsx";
import RifqaLogo from "./components/RifqaLogo.jsx";

// Color palette for members
const MEMBER_COLORS = [
  "#6366F1", "#10B981", "#F59E0B", "#EF4444",
  "#8B5CF6", "#EC4899", "#14B8A6", "#F97316"
];

const MAX_NAME_LENGTH = 30; // also enforced by firestore.rules
const STRAY_DISTANCE_M = 200;

function playPingSound() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    // Loud 6-stage alert sequence over 3.5 seconds
    [0, 0.4, 0.8, 1.2, 1.6, 2.0].forEach((delay, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain); gain.connect(ctx.destination);
      osc.type = "sine";
      const freq = idx % 2 === 0 ? 880 : 1320;
      osc.frequency.setValueAtTime(freq, ctx.currentTime + delay);
      gain.gain.setValueAtTime(0.8, ctx.currentTime + delay);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + delay + 0.35);
      osc.start(ctx.currentTime + delay);
      osc.stop(ctx.currentTime + delay + 0.35);
    });
  } catch {
    // Web Audio unavailable or blocked until a user gesture: vibration still runs
  }

  // Heavy vibration pattern for pocket awareness
  if (navigator.vibrate) {
    navigator.vibrate([400, 150, 400, 150, 400, 150, 600, 200, 800]);
  }
}

function playRegroupSiren() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    [0, 0.3, 0.6, 0.9, 1.2, 1.5, 1.8, 2.1].forEach((delay, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain); gain.connect(ctx.destination);
      osc.type = "sawtooth";
      const freq = idx % 2 === 0 ? 750 : 1100;
      osc.frequency.setValueAtTime(freq, ctx.currentTime + delay);
      gain.gain.setValueAtTime(0.7, ctx.currentTime + delay);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + delay + 0.28);
      osc.start(ctx.currentTime + delay);
      osc.stop(ctx.currentTime + delay + 0.28);
    });
  } catch {
    // Web Audio unavailable or blocked until a user gesture: vibration still runs
  }

  if (navigator.vibrate) {
    navigator.vibrate([600, 200, 600, 200, 600, 200, 1000]);
  }
}

function Toast({ message, onDone }) {
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;
  // Restart the 5 s timer whenever a new message replaces the current one
  useEffect(() => {
    const t = setTimeout(() => onDoneRef.current(), 5000);
    return () => clearTimeout(t);
  }, [message]);
  return (
    <div style={{
      position: "fixed", top: 20, left: "50%", zIndex: 9999,
      transform: "translateX(-50%)",
      background: "var(--surface)", backdropFilter: "blur(16px)",
      border: "1px solid var(--accent)", borderRadius: 99,
      padding: "14px 26px", fontWeight: 700, fontSize: 14,
      color: "var(--text)", boxShadow: "0 8px 32px rgba(0,0,0,0.3), 0 0 20px var(--accent-glow)",
      display: "flex", alignItems: "center", gap: 10,
      animation: "ping-enter 0.3s cubic-bezier(0.22,1,0.36,1)",
      whiteSpace: "nowrap"
    }}>
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--accent)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/>
        <path d="M13.73 21a2 2 0 0 1-3.46 0"/>
      </svg>
      {message}
    </div>
  );
}

function RegroupModal({ alertData, members, onAcceptRegroup, onDismiss }) {
  useEffect(() => {
    playRegroupSiren();
  }, []);

  const sender = members.find(m => m.uid === alertData.triggeredBy) || { name: alertData.triggeredByName };

  return (
    <div style={{
      position: "fixed", inset: 0, zIndex: 9999,
      background: "rgba(10, 10, 20, 0.88)",
      backdropFilter: "blur(24px)",
      display: "flex", alignItems: "center", justifyContent: "center",
      padding: 20, animation: "ping-enter 0.3s ease"
    }}>
      <div style={{
        background: "linear-gradient(135deg, rgba(220, 38, 38, 0.95), rgba(153, 27, 27, 0.98))",
        border: "2px solid rgba(255, 255, 255, 0.3)",
        borderRadius: 28, padding: "30px 24px", maxWidth: 440, width: "100%",
        textAlign: "center", boxShadow: "0 25px 60px rgba(220, 38, 38, 0.6), 0 0 40px rgba(239, 68, 68, 0.4)",
        color: "white"
      }}>
        <div style={{
          width: 76, height: 76, borderRadius: "50%",
          background: "rgba(255, 255, 255, 0.2)",
          display: "flex", alignItems: "center", justifyContent: "center",
          fontSize: 38, margin: "0 auto 16px",
          boxShadow: "0 0 30px rgba(255, 255, 255, 0.5)",
          animation: "pulse-ring 1s ease-out infinite"
        }}>
          🚨
        </div>
        <div style={{ fontWeight: 900, fontSize: 22, letterSpacing: 0.5, marginBottom: 8, textTransform: "uppercase" }}>
          Regroupement Urgent !
        </div>
        <div style={{ fontSize: 14, color: "rgba(255, 255, 255, 0.9)", lineHeight: 1.5, marginBottom: 24 }}>
          <strong style={{ color: "#FDE047", fontSize: 17 }}>{alertData.triggeredByName}</strong> demande le rassemblement immédiat de tous les membres.
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <button
            onClick={() => onAcceptRegroup(sender)}
            style={{
              padding: "16px", borderRadius: 16, border: "none",
              background: "#FFFFFF", color: "#B91C1C", fontWeight: 800, fontSize: 15,
              cursor: "pointer", boxShadow: "0 8px 25px rgba(0, 0, 0, 0.3)",
              display: "flex", alignItems: "center", justifyContent: "center", gap: 8
            }}
          >
            <span>📍</span> Définir le RDV sur {alertData.triggeredByName} & Itinéraire
          </button>

          <button
            onClick={onDismiss}
            style={{
              padding: "14px", borderRadius: 16, border: "1px solid rgba(255, 255, 255, 0.3)",
              background: "rgba(255, 255, 255, 0.12)", color: "#FFFFFF", fontWeight: 700, fontSize: 14,
              cursor: "pointer"
            }}
          >
            Fermer l'alerte
          </button>
        </div>
      </div>
    </div>
  );
}

export default function MainApp({ sessionId, userName: rawUserName, onLeave }) {
  const userName = (rawUserName || "").trim().slice(0, MAX_NAME_LENGTH) || "Membre";
  // Android app: explicit consent before background location starts (see LocationConsent)
  const [locationConsent, setLocationConsent] = useState(() => !isNative || hasLocationConsent());
  const geo = useGeoLocation({ enabled: locationConsent });
  const myUid = useRef(null);
  const [fbStatus, setFbStatus] = useState("connecting");
  const [members, setMembers] = useState([]);
  const [showInvite, setShowInvite] = useState(false);
  const [regroupAlert, setRegroupAlert] = useState(null);
  const [pingToast, setPingToast] = useState(null);
  const [meetingPoint, setMeetingPoint] = useState(null);
  const [isPickingRDV, setIsPickingRDV] = useState(false);
  const [tempRDVPoint, setTempRDVPoint] = useState(null);
  const [viewMode, setViewMode] = useState("map");
  // True once our member document exists: the security rules only let members of a
  // session read it, so listeners must wait for this.
  const [joined, setJoined] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  // sessions/{sessionId}: owner, expiry, closed, removed (undefined = still loading)
  const [group, setGroup] = useState(undefined);

  // ── Auth ────────────────────────────────────────────────────────────────────
  // Reuse whoever is signed in (email account or guest); only create an anonymous
  // user when nobody is. Calling signInAnonymously unconditionally replaced
  // email-account sessions with a new anonymous user.
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      if (u) {
        myUid.current = u.uid;
        setFbStatus("online");
      } else {
        signInAnonymously(auth).catch(() => setFbStatus("error"));
      }
    });
    return unsub;
  }, []);

  // ── Group document: may I (still) be here? ──────────────────────────────────
  useEffect(() => {
    if (fbStatus !== "online" || !sessionId) return undefined;
    return onSnapshot(
      doc(db, "sessions", sessionId),
      (snap) => setGroup(snap.exists() ? snap.data() : null),
      (err) => {
        console.error("Group listener error:", err);
        setGroup(null);
      }
    );
  }, [fbStatus, sessionId]);

  const groupState = group === undefined ? "loading" : groupStatus(group, myUid.current, now);
  const groupOk = groupState === "ok";
  const isOwner = !!group && group.ownerUid === myUid.current;

  // Re-evaluate member freshness periodically even when no snapshot arrives
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 10_000);
    return () => clearInterval(t);
  }, []);

  // ── Browser Notifications & Unload Presence Handler ─────────────────────────
  useEffect(() => {
    // Android asks for this right after the location consent instead
    if (!isNative) requestNotificationPermission();

    const markOffline = () => {
      const uid = myUid.current;
      if (uid && sessionId) {
        setDoc(
          doc(db, "sessions", sessionId, "members", uid),
          { online: false, updatedAt: serverTimestamp() },
          { merge: true }
        ).catch(() => {});
      }
    };

    window.addEventListener("beforeunload", markOffline);
    window.addEventListener("pagehide", markOffline);

    return () => {
      window.removeEventListener("beforeunload", markOffline);
      window.removeEventListener("pagehide", markOffline);
    };
  }, [sessionId]);

  // ── Stable ref for GPS (avoid interval restarts on every GPS tick) ──────────
  const geoRef = useRef(geo);
  useEffect(() => { geoRef.current = geo; }, [geo]);

  // ── Publish my position ─────────────────────────────────────────────────────
  // Checked every 2 s, written only on real movement (≥ 10 m) or as a 15 s heartbeat.
  const lastWriteRef = useRef(null);
  useEffect(() => {
    // Never write into a group that is missing, closed, expired or that removed me
    if (fbStatus !== "online" || !groupOk) return;
    const uid = myUid.current;
    if (!uid) return;

    const color = MEMBER_COLORS[uid.charCodeAt(0) % MEMBER_COLORS.length];
    let cancelled = false;

    const writePosition = (force = false) => {
      const g = geoRef.current;
      const next = { lat: g.lat ?? null, lng: g.lng ?? null };
      const t = Date.now();
      if (!force && !shouldWritePosition({ last: lastWriteRef.current, next, now: t, distanceFn: haversineMeters })) return;
      lastWriteRef.current = { ...next, at: t };

      setDoc(doc(db, "sessions", sessionId, "members", uid), {
        uid, name: userName, color,
        lat: next.lat,
        lng: next.lng,
        accuracy: g.accuracy ?? null,
        gpsLive: g.status === "live",
        online: true,
        updatedAt: serverTimestamp(),
        expireAt: expiryDate(t),
      }, { merge: true })
        .then(() => { if (!cancelled) setJoined(true); })
        .catch((err) => {
          console.error("Position write failed:", err);
          lastWriteRef.current = null; // retry on the next tick
        });
    };

    writePosition(true);
    const interval = setInterval(writePosition, 2000);

    // Android app: tell the background reporter who we are, so positions keep being
    // published (via native HTTP) while the app is closed or the screen is locked.
    let native = null;
    if (isNative) {
      import("./native/locationService.js").then((mod) => {
        if (cancelled) return;
        native = mod;
        mod.setReportingContext({ sessionId, uid, name: userName, color });
      });
    }

    return () => {
      cancelled = true;
      clearInterval(interval);
      native?.setReportingContext(null);
    };
  }, [fbStatus, groupOk, sessionId, userName]);

  // ── Listen to members ───────────────────────────────────────────────────────
  useEffect(() => {
    if (!sessionId || !joined) return;
    const unsub = onSnapshot(
      collection(db, "sessions", sessionId, "members"),
      (snap) => {
        const list = snap.docs
          .map(docSnap => {
            const m = docSnap.data();
            return { ...m, id: m.uid || docSnap.id, isYou: m.uid === myUid.current };
          });
        setMembers(list);
      },
      (err) => {
        console.error("Firestore error:", err);
      }
    );
    return unsub;
  }, [sessionId, joined]);

  // Online = no explicit leave AND a heartbeat within the last 45 s. Closing the
  // tab or losing the network no longer leaves a "ghost" member forever.
  const activeMembers = useMemo(() => {
    return members.filter(m => m.isYou || isMemberOnline(m, now));
  }, [members, now]);

  const myColor = useMemo(() => {
    const me = activeMembers.find(m => m.isYou);
    if (me?.color) return me.color;
    const uid = myUid.current;
    if (!uid) return MEMBER_COLORS[0];
    return MEMBER_COLORS[uid.charCodeAt(0) % MEMBER_COLORS.length];
    // fbStatus: myUid is a ref, so re-run once auth resolves
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeMembers, fbStatus]);

  const lastHandledRegroupId = useRef(null);
  const lastSeenPingId = useRef(null);

  // ── Regroup listener ────────────────────────────────────────────────────────
  useEffect(() => {
    if (!sessionId || !joined) return;
    const ref = doc(db, "sessions", sessionId, "meta", "regroup");
    const unsub = onSnapshot(ref, (snap) => {
      if (!snap.exists()) return;
      const d = snap.data();
      if (d.active && d.id && d.id !== lastHandledRegroupId.current) {
        lastHandledRegroupId.current = d.id;
        // An old alert left in Firestore must not ring for someone who joins later
        const sentAt = toMillis(d.triggeredAt) ?? d.id;
        if (!isFreshEvent(sentAt)) return;
        if (d.triggeredBy !== myUid.current) {
          setRegroupAlert(d);
          notify("🚨 RIFQA — REGROUPEMENT URGENT", {
            body: `${d.triggeredByName} demande le rassemblement immédiat du groupe !`,
            requireInteraction: true,
            tag: "rifqa-regroup",
            key: `regroup:${d.id}`,
            vibrate: [600, 200, 600, 200, 600],
          });
        } else {
          setPingToast("🚨 Demande de regroupement envoyée au groupe !");
        }
      }
    });
    return unsub;
  }, [sessionId, joined]);

  // ── Single Group Meeting Point Listener ────────────────────────────────────
  useEffect(() => {
    if (!sessionId || !joined) return;
    const ref = doc(db, "sessions", sessionId, "meta", "meetingPoint");
    const unsub = onSnapshot(ref, (snap) => {
      if (snap.exists() && snap.data()?.active) {
        setMeetingPoint(snap.data());
      } else {
        setMeetingPoint(null);
      }
    });
    return unsub;
  }, [sessionId, joined]);

  // ── Ping listener ───────────────────────────────────────────────────────────
  useEffect(() => {
    if (!sessionId || !joined) return;
    const ref = doc(db, "sessions", sessionId, "meta", "ping");
    const unsub = onSnapshot(ref, (snap) => {
      if (!snap.exists()) return;
      const d = snap.data();
      if (d.to === myUid.current && d.pingId && d.pingId !== lastSeenPingId.current) {
        lastSeenPingId.current = d.pingId;
        if (!isFreshEvent(d.ts)) return;
        playPingSound();
        setPingToast(`🔔 ${d.from} vous cherche !`);
        notify("🔔 RIFQA — NOUVEAU PING", {
          body: `${d.from} cherche à vous joindre !`,
          tag: "rifqa-ping",
          key: `ping:${d.pingId}`,
        });
      }
    });
    return unsub;
  }, [sessionId, joined]);

  const [messages, setMessages] = useState([]);

  // ── Group Chat Listener ───────────────────────────────────────────────────
  useEffect(() => {
    if (!sessionId || !joined) return;
    // limitToLast: the 100 MOST RECENT messages. limit(100) on an ascending query
    // returned the first 100 ever sent, so new messages stopped appearing.
    const q = query(
      collection(db, "sessions", sessionId, "messages"),
      orderBy("ts", "asc"),
      limitToLast(100)
    );
    const unsub = onSnapshot(q, (snap) => {
      const msgs = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      setMessages(msgs);
    }, (err) => console.error("Chat listener error:", err));
    return unsub;
  }, [sessionId, joined]);

  const handleSendMessage = useCallback(async (rawText, type = "user") => {
    const text = (rawText || "").trim().slice(0, 500);
    if (!sessionId || !text || !myUid.current) return;
    try {
      await addDoc(collection(db, "sessions", sessionId, "messages"), {
        text,
        uid: myUid.current,
        name: userName,
        color: myColor,
        type,
        ts: serverTimestamp(),
        expireAt: expiryDate(),
      });
    } catch (e) {
      console.error("Error sending message:", e);
    }
  }, [sessionId, userName, myColor]);

  function triggerRegroup() {
    const ref = doc(db, "sessions", sessionId, "meta", "regroup");
    const id = Date.now();
    setDoc(ref, {
      id,
      active: true,
      triggeredBy: myUid.current,
      triggeredByName: userName,
      triggeredAt: serverTimestamp(),
      expireAt: expiryDate(),
    }).catch(console.error);
    handleSendMessage(`🚨 REGROUPEMENT URGENT demandé par ${userName} !`, "system");
  }

  function sendPing(targetUid) {
    const pingId = Date.now();
    setDoc(doc(db, "sessions", sessionId, "meta", "ping"), {
      pingId,
      to: targetUid,
      from: userName,
      fromUid: myUid.current,
      ts: Date.now(),
      expireAt: expiryDate(),
    }).catch(console.error);
  }

  async function handleSetMeetingPoint(place) {
    const uid = myUid.current;
    if (!uid) return;
    try {
      const ref = doc(db, "sessions", sessionId, "meta", "meetingPoint");
      await setDoc(ref, {
        active: true,
        lat: place.lat,
        lng: place.lng,
        name: String(place.name ?? place.displayName ?? "Point de RDV").slice(0, 200),
        setBy: userName,
        setByUid: uid,
        updatedAt: serverTimestamp(),
        expireAt: expiryDate(),
      });
      const ptName = place.name ?? "Point de RDV";
      setPingToast(`📍 RDV du groupe fixé à "${ptName}"`);
      handleSendMessage(`📍 Point de RDV fixé à "${ptName}" par ${userName}`, "system");
    } catch (e) {
      console.error("Error setting meeting point:", e);
    }
    setIsPickingRDV(false);
    setTempRDVPoint(null);
  }

  async function handleClearMeetingPoint() {
    try {
      const ref = doc(db, "sessions", sessionId, "meta", "meetingPoint");
      await setDoc(ref, { active: false }, { merge: true });
      setPingToast("📍 Point de RDV retiré");
      handleSendMessage(`📍 Point de RDV retiré par ${userName}`, "system");
    } catch (e) {
      console.error("Error clearing meeting point:", e);
    }
  }

  const handleComputeOptimalBarycenter = useCallback(async () => {
    const validMembers = activeMembers.filter(m => m.lat != null && m.lng != null);
    if (validMembers.length === 0) {
      setPingToast("⚠️ Impossible de calculer : aucune position GPS membre disponible.");
      return;
    }

    // Geometric median (Weiszfeld): minimises the total straight-line distance
    // everyone has to walk. A plain average would minimise squared distances,
    // which gets dragged towards whoever is furthest away.
    const { lat: avgLat, lng: avgLng } = geometricMedian(validMembers);

    let placeName = `📍 Point Optimal Équidistant (${validMembers.length} membre${validMembers.length > 1 ? "s" : ""})`;
    try {
      const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${avgLat}&lon=${avgLng}&zoom=17&accept-language=fr`);
      if (res.ok) {
        const data = await res.json();
        const shortName = data.display_name?.split(",").slice(0, 2).join(",");
        if (shortName) {
          placeName = `⚡ RDV Central Optimal (${shortName})`;
        }
      }
    } catch {
      // Reverse geocoding is cosmetic: keep the generic name
    }

    await handleSetMeetingPoint({
      lat: avgLat,
      lng: avgLng,
      name: placeName
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- handleSetMeetingPoint only reads refs/props
  }, [activeMembers]);

  const handleMapClickForRDV = useCallback(async ({ lat, lng }) => {
    // Immediately set coordinates as placeholder
    setTempRDVPoint({ lat, lng, name: `📍 ${lat.toFixed(5)}, ${lng.toFixed(5)}` });

    try {
      // ── STEP 1: Overpass API — finds the exact named POI at the clicked spot ──
      // Searches within 40m for: sports fields, amenities, buildings, leisure, tourism
      const overpassQuery = `
        [out:json][timeout:6];
        (
          way["name"]["sport"](around:50,${lat},${lng});
          way["name"]["leisure"](around:50,${lat},${lng});
          way["name"]["amenity"](around:50,${lat},${lng});
          way["name"]["building"](around:50,${lat},${lng});
          way["name"]["tourism"](around:50,${lat},${lng});
          way["name"]["historic"](around:50,${lat},${lng});
          node["name"]["amenity"](around:50,${lat},${lng});
          node["name"]["sport"](around:50,${lat},${lng});
          node["name"]["leisure"](around:50,${lat},${lng});
        );
        out center 1;
      `;

      let bestName = null;

      const ovRes = await fetch("https://overpass-api.de/api/interpreter", {
        method: "POST",
        body: `data=${encodeURIComponent(overpassQuery)}`,
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
      });

      if (ovRes.ok) {
        const ovData = await ovRes.json();
        if (ovData.elements?.length > 0) {
          // Priority: sport > leisure > amenity > building > generic name
          const sorted = ovData.elements.sort((a, b) => {
            const priority = (el) => {
              if (el.tags?.sport) return 0;
              if (el.tags?.leisure) return 1;
              if (el.tags?.amenity) return 2;
              if (el.tags?.building) return 3;
              return 4;
            };
            return priority(a) - priority(b);
          });
          const el = sorted[0];
          const rawName = el.tags?.["name:fr"] || el.tags?.name;
          if (rawName) {
            bestName = rawName;
          }
        }
      }

      // ── STEP 2: Fallback — Nominatim reverse geocoding ──
      if (!bestName) {
        const nomRes = await fetch(
          `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=18&addressdetails=1&namedetails=1&accept-language=fr`
        );
        if (nomRes.ok) {
          const data = await nomRes.json();
          const addr = data.address || {};
          // Prefer named POI over street names
          const poi = data.name
            || addr.amenity || addr.leisure || addr.sport
            || addr.building || addr.tourism || addr.historic
            || addr.university || addr.school || addr.college;
          const isRoad = data.type === "road" || data.type === "residential"
            || data.type === "secondary" || data.category === "highway";

          if (poi && !isRoad) {
            const area = addr.suburb || addr.neighbourhood || addr.road;
            bestName = area && !poi.includes(area) ? `${poi}, ${area}` : poi;
          } else {
            // Last resort: first 2 parts of display_name
            bestName = data.display_name?.split(",").slice(0, 2).join(",") || data.display_name;
          }
        }
      }

      if (bestName) {
        setTempRDVPoint({ lat, lng, name: bestName });
      }
    } catch {
      // Keep the coordinate fallback already set above
    }
  }, []);

  const you = activeMembers.find(m => m.isYou);
  const strayMembers = useMemo(() => activeMembers.filter(m => {
    if (m.isYou || m.lat == null || m.lng == null || you?.lat == null) return false;
    return haversineMeters(you.lat, you.lng, m.lat, m.lng) > STRAY_DISTANCE_M;
  }), [activeMembers, you]);
  const strayMemberIds = useMemo(() => new Set(strayMembers.map(m => m.id)), [strayMembers]);

  async function handleAcceptRegroup(alertSender) {
    setRegroupAlert(null);
    if (alertSender?.lat != null && alertSender?.lng != null) {
      await handleSetMeetingPoint({
        lat: alertSender.lat,
        lng: alertSender.lng,
        name: `📍 RDV Regroupement (${alertSender.name})`
      });
    }
  }

  // Leaving deletes my position: the privacy promise is "removed when you leave".
  // (Closing the tab only marks me offline, so a reload can resume the session.)
  const handleExplicitLeave = () => {
    if (myUid.current && sessionId) {
      deleteDoc(doc(db, "sessions", sessionId, "members", myUid.current)).catch(() => {});
    }
    onLeave();
  };

  // ── Owner actions ───────────────────────────────────────────────────────────
  async function handleRemoveMember(member) {
    try {
      await removeMember(sessionId, member.uid || member.id);
      setPingToast(`${member.name} a été retiré du groupe`);
      handleSendMessage(`🚫 ${member.name} a été retiré du groupe par ${userName}`, "system");
    } catch (err) {
      console.error("Remove member failed:", err);
      setPingToast("⚠️ Impossible de retirer ce membre. Vérifiez votre connexion.");
    }
  }

  async function handleCloseGroup() {
    try {
      await closeGroup(sessionId);
      onLeave();
    } catch (err) {
      console.error("Close group failed:", err);
      setPingToast("⚠️ Impossible de fermer le groupe. Vérifiez votre connexion.");
    }
  }

  async function handleAcceptLocation() {
    saveLocationConsent();
    await requestNotificationPermission(); // Android 13+: needed for the sharing notification
    setLocationConsent(true); // starts the watcher, which asks for the location permission
  }

  async function openLocationSettings() {
    const { openAppSettings } = await import("./native/locationService.js");
    openAppSettings();
  }

  // Missing, closed, expired group, or removed from it: explain and go back
  if (groupState !== "ok" && groupState !== "loading") {
    return (
      <div role="alert" style={{
        width: "100vw", height: "100vh", display: "flex", flexDirection: "column", alignItems: "center",
        justifyContent: "center", gap: 18, padding: 24, textAlign: "center", background: "var(--bg)", color: "var(--text)",
      }}>
        <RifqaLogo size={34} layout="horizontal" />
        <div style={{ fontSize: 16, fontWeight: 700, maxWidth: 360, lineHeight: 1.5 }}>
          {GROUP_STATUS_MESSAGES[groupState]}
        </div>
        <button onClick={onLeave} style={{
          padding: "14px 24px", borderRadius: 14, border: "none", background: "var(--accent)",
          color: "#fff", fontWeight: 800, fontSize: 15, cursor: "pointer",
        }}>
          Retour à l'accueil
        </button>
      </div>
    );
  }

  return (
    <div style={{ width: "100vw", height: "100vh", position: "relative", overflow: "hidden" }}>
      {!locationConsent && (
        <LocationConsent onAccept={handleAcceptLocation} onDecline={handleExplicitLeave} />
      )}

      {/* Android: location refused in system settings */}
      {isNative && geo.status === "denied" && (
        <div role="alert" style={{
          position: "absolute", top: 64, left: 12, right: 12, zIndex: 760,
          background: "var(--surface)", border: "1px solid var(--danger)", borderRadius: 16,
          padding: "12px 14px", display: "flex", alignItems: "center", gap: 10, color: "var(--text)",
          fontSize: 13, boxShadow: "0 8px 30px rgba(0,0,0,0.35)",
        }}>
          <span style={{ flex: 1 }}>
            La localisation est désactivée pour RIFQA : votre groupe ne vous voit pas.
          </span>
          <button onClick={openLocationSettings} style={{
            border: "none", borderRadius: 10, padding: "8px 12px", background: "var(--accent)",
            color: "#fff", fontWeight: 700, fontSize: 12, cursor: "pointer", whiteSpace: "nowrap",
          }}>
            Réglages
          </button>
        </div>
      )}

      {/* Toast / Banners */}
      {pingToast && <Toast message={pingToast} onDone={() => setPingToast(null)} />}
      
      {/* Regroup Urgent Modal */}
      {regroupAlert && (
        <RegroupModal
          alertData={regroupAlert}
          members={activeMembers}
          onAcceptRegroup={handleAcceptRegroup}
          onDismiss={() => setRegroupAlert(null)}
        />
      )}

      {/* Stray Members Warning Banner */}
      {!isPickingRDV && strayMembers.length > 0 && (
        <div style={{
          position: "absolute", top: 64, left: "50%", transform: "translateX(-50%)",
          zIndex: 750, pointerEvents: "auto",
          background: "linear-gradient(135deg, rgba(239,68,68,0.95), rgba(185,28,28,0.95))",
          backdropFilter: "blur(14px)",
          border: "1px solid rgba(255,255,255,0.3)",
          borderRadius: 22, padding: "8px 18px",
          display: "flex", alignItems: "center", gap: 10,
          boxShadow: "0 8px 30px rgba(239,68,68,0.6)",
          color: "white", animation: "ping-enter 0.35s ease",
          maxWidth: "90vw", whiteSpace: "nowrap"
        }}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/>
            <line x1="12" y1="9" x2="12" y2="13"/>
            <line x1="12" y1="17" x2="12.01" y2="17"/>
          </svg>
          <div style={{ fontSize: 12, fontWeight: 700 }}>
            {strayMembers.length === 1 ? (
              <span><strong>{strayMembers[0].name}</strong> s'est éloigné(e) du groupe ({Math.round(haversineMeters(you.lat, you.lng, strayMembers[0].lat, strayMembers[0].lng))}m)</span>
            ) : (
              <span>{strayMembers.length} membres sont éloignés du groupe (&gt;200m)</span>
            )}
          </div>
        </div>
      )}

      {/* Fullscreen View Containers — always mounted to keep Leaflet alive */}
      <div style={{
        position: "absolute", top: 58, left: 0, right: 0, bottom: 0,
        visibility: viewMode === "map" ? "visible" : "hidden",
        pointerEvents: viewMode === "map" ? "auto" : "none",
        zIndex: viewMode === "map" ? 1 : 0,
      }}>
        <MapView
          members={activeMembers}
          meetingPoint={meetingPoint}
          isPickingRDV={isPickingRDV}
          tempRDVPoint={tempRDVPoint}
          strayMemberIds={strayMemberIds}
          viewMode={viewMode}
          onMapClick={handleMapClickForRDV}
        />
      </div>
      <div style={{
        position: "absolute", top: 58, left: 0, right: 0, bottom: 0,
        visibility: viewMode === "radar" ? "visible" : "hidden",
        pointerEvents: viewMode === "radar" ? "auto" : "none",
        zIndex: viewMode === "radar" ? 1 : 0,
      }}>
        <RadarView members={activeMembers} />
      </div>

      {/* Top bar (floating) */}
      {!isPickingRDV && (
        <div style={{
          position: "absolute", top: 0, left: 0, right: 0, zIndex: 600,
          padding: "12px 16px",
          display: "flex", alignItems: "center", justifyContent: "space-between",
          background: "var(--surface)",
          borderBottom: "1px solid var(--border)",
          boxShadow: "0 2px 12px rgba(0,0,0,0.15)"
        }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <RifqaLogo size={28} layout="horizontal" />
            <div style={{
              fontSize: 10, color: "var(--text-dim)",
              display: "flex", alignItems: "center", gap: 4,
              background: "var(--surface2)",
              padding: "4px 10px",
              borderRadius: 20,
              border: "1px solid var(--border)"
            }}>
              <div style={{
                width: 6, height: 6, borderRadius: "50%",
                background: fbStatus === "online" ? "var(--success)" : fbStatus === "error" ? "var(--danger)" : "var(--accent2)",
                boxShadow: fbStatus === "online" ? "0 0 6px var(--success)" : "none"
              }} />
              {fbStatus === "online"
                ? `${activeMembers.length} en direct`
                : fbStatus === "error" ? "Hors ligne" : "Connexion…"}
            </div>
          </div>

          {/* View Toggle */}
          <div style={{ display: "flex", background: "var(--surface2)", borderRadius: 12, padding: 3, border: "1px solid var(--border)" }}>
            <button onClick={() => setViewMode("map")} style={{
              background: viewMode === "map" ? "var(--accent)" : "transparent",
              color: viewMode === "map" ? "#fff" : "var(--text-dim)",
              border: "none", borderRadius: 9, padding: "5px 14px", fontSize: 12, fontWeight: 700, transition: "all 0.2s",
              display: "flex", alignItems: "center", gap: 5
            }}>
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <polygon points="3 6 9 3 15 6 21 3 21 18 15 21 9 18 3 21"/>
                <line x1="9" y1="3" x2="9" y2="18"/>
                <line x1="15" y1="6" x2="15" y2="21"/>
              </svg>
              Carte
            </button>
            <button onClick={() => setViewMode("radar")} style={{
              background: viewMode === "radar" ? "var(--accent)" : "transparent",
              color: viewMode === "radar" ? "#fff" : "var(--text-dim)",
              border: "none", borderRadius: 9, padding: "5px 14px", fontSize: 12, fontWeight: 700, transition: "all 0.2s",
              display: "flex", alignItems: "center", gap: 5
            }}>
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="2"/>
                <path d="M16.24 7.76a6 6 0 0 1 0 8.49m-8.48-.01a6 6 0 0 1 0-8.49m11.31-2.82a10 10 0 0 1 0 14.14m-14.14 0a10 10 0 0 1 0-14.14"/>
              </svg>
              Radar
            </button>
          </div>
        </div>
      )}

      {/* Member Sheet (bottom drawer) */}
      {!isPickingRDV && (
        <MemberSheet
          members={activeMembers}
          you={you}
          geoStatus={geo.status}
          geoAccuracy={geo.accuracy}
          sessionId={sessionId}
          meetingPoint={meetingPoint}
          myUid={myUid.current}
          onPing={sendPing}
          onRegroup={triggerRegroup}
          onInvite={() => setShowInvite(true)}
          onSetMeetingPoint={() => setIsPickingRDV(true)}
          onComputeOptimalPoint={handleComputeOptimalBarycenter}
          onClearMeetingPoint={handleClearMeetingPoint}
          onLeave={handleExplicitLeave}
          messages={messages}
          onSendMessage={handleSendMessage}
          userName={userName}
          userColor={myColor}
          isOwner={isOwner}
          onRemoveMember={handleRemoveMember}
          onCloseGroup={handleCloseGroup}
        />
      )}

      {/* Google Maps Style RDV Picker Overlay */}
      {isPickingRDV && (
        <RDVPickerBar
          tempPoint={tempRDVPoint}
          onSelectSearchResult={p => setTempRDVPoint(p)}
          onConfirm={handleSetMeetingPoint}
          onComputeOptimalPoint={handleComputeOptimalBarycenter}
          onCancel={() => { setIsPickingRDV(false); setTempRDVPoint(null); }}
        />
      )}

      {/* Invite Modal */}
      {showInvite && <InviteModal sessionId={sessionId} onClose={() => setShowInvite(false)} />}
    </div>
  );
}
