import { useState, useEffect, useRef, useCallback, useMemo, lazy, Suspense } from "react";
import { useGeoLocation } from "./hooks/useGeoLocation.js";
import { haversineMeters, geometricMedian } from "./lib/geo.js";
import { requestNotificationPermission } from "./lib/notify.js";
import { isNative } from "./lib/platform.js";
import { GROUP_STATUS_MESSAGES } from "./lib/groupRules.js";
import { useSession } from "./hooks/useSession.js";
import { usePresence } from "./hooks/usePresence.js";
import { useChat } from "./hooks/useChat.js";
import { useRegroup } from "./hooks/useRegroup.js";
import { useMeetingPoint } from "./hooks/useMeetingPoint.js";
import { useWakeLock } from "./hooks/useWakeLock.js";
import { useOnline } from "./hooks/useOnline.js";
import { playRegroupSiren } from "./lib/sounds.js";
import { removeMember, closeGroup, deleteMyData } from "./lib/groups.js";
import { reverseGeocode, nearbyPlaceName } from "./lib/maps.js";
import LocationConsent, { hasLocationConsent, saveLocationConsent } from "./components/LocationConsent.jsx";
import MapView from "./components/MapView.jsx";
// The radar is only downloaded the first time it is opened
const RadarView = lazy(() => import("./components/RadarView.jsx"));
import MemberSheet from "./components/MemberSheet.jsx";
import InviteModal from "./components/InviteModal.jsx";
import RDVPickerBar from "./components/RDVPickerBar.jsx";
import RifqaLogo from "./components/RifqaLogo.jsx";

const MAX_NAME_LENGTH = 30; // also enforced by firestore.rules
const STRAY_DISTANCE_M = 200;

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
  // Explicit consent before any location is shared (website and app)
  const [locationConsent, setLocationConsent] = useState(hasLocationConsent);
  // "Pause sharing": GPS off, my position removed from the group until I resume
  const [sharingPaused, setSharingPaused] = useState(false);
  // Battery saver: fewer writes, coarser GPS (remembered on this device)
  const [batterySaver, setBatterySaver] = useState(() => {
    try { return localStorage.getItem("rifqa-battery-saver") === "1"; } catch { return false; }
  });
  function toggleBatterySaver() {
    setBatterySaver((on) => {
      try { localStorage.setItem("rifqa-battery-saver", on ? "0" : "1"); } catch { /* not persisted */ }
      return !on;
    });
  }
  const [geoRetry, setGeoRetry] = useState(0);
  const rawGeo = useGeoLocation({ enabled: locationConsent && !sharingPaused, highAccuracy: !batterySaver, retry: geoRetry });
  const online = useOnline();
  const geo = sharingPaused
    ? { lat: null, lng: null, accuracy: null, status: "paused" }
    : locationConsent ? rawGeo : { ...rawGeo, lat: null, lng: null, status: "waiting" };
  const { uid, uidRef: myUid, fbStatus, groupState, groupOk, isOwner, now } = useSession(sessionId);
  const [showInvite, setShowInvite] = useState(false);
  const [pingToast, setPingToast] = useState(null);
  const [isPickingRDV, setIsPickingRDV] = useState(false);
  const [tempRDVPoint, setTempRDVPoint] = useState(null);
  const [viewMode, setViewMode] = useState("map");

  // Website: the browser stops GPS when the phone locks, so keep the screen on and say so
  const screenHeld = useWakeLock(!isNative && locationConsent);
  const [showScreenNotice, setShowScreenNotice] = useState(() => {
    if (isNative) return false;
    try { return sessionStorage.getItem("rifqa-screen-notice") !== "hidden"; } catch { return true; }
  });
  function hideScreenNotice() {
    setShowScreenNotice(false);
    try { sessionStorage.setItem("rifqa-screen-notice", "hidden"); } catch { /* shown again next time */ }
  }

  const { visibleMembers, liveMembers, you, joined, myColor } = usePresence({
    sessionId, uid, fbStatus, groupOk, userName, geo, now, mode: batterySaver ? "saver" : "normal",
  });
  // Live members drive the radar, stray warnings, the central point and the counter;
  // stale/offline members stay visible, greyed, with their last update.
  const activeMembers = liveMembers;

  const { messages, sendMessage: handleSendMessage } = useChat({
    sessionId, joined, uid, userName, color: myColor,
  });

  const { regroupAlert, dismissRegroup, triggerRegroup, sendPing } = useRegroup({
    sessionId, joined, uid, userName, sendMessage: handleSendMessage, onToast: setPingToast,
  });

  const { meetingPoint, setMeetingPoint, clearMeetingPoint } = useMeetingPoint({
    sessionId, joined, uid, userName,
  });

  async function handleSetMeetingPoint(place) {
    try {
      await setMeetingPoint(place);
      const ptName = place.name ?? "Point de RDV";
      setPingToast(`📍 RDV du groupe fixé à "${ptName}"`);
      handleSendMessage(`📍 Point de RDV fixé à "${ptName}" par ${userName}`, "system");
    } catch (e) {
      console.error("Error setting meeting point:", e);
      setPingToast("⚠️ Point de RDV non enregistré. Vérifiez votre connexion et réessayez.");
    }
    setIsPickingRDV(false);
    setTempRDVPoint(null);
  }

  async function handleClearMeetingPoint() {
    try {
      await clearMeetingPoint();
      setPingToast("📍 Point de RDV retiré");
      handleSendMessage(`📍 Point de RDV retiré par ${userName}`, "system");
    } catch (e) {
      console.error("Error clearing meeting point:", e);
      setPingToast("⚠️ Impossible de retirer le point de RDV. Réessayez.");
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
    const shortName = await reverseGeocode(avgLat, avgLng, { zoom: 17 }); // cosmetic: null on failure
    if (shortName) placeName = `⚡ RDV Central Optimal (${shortName})`;

    await handleSetMeetingPoint({
      lat: avgLat,
      lng: avgLng,
      name: placeName
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- handleSetMeetingPoint only reads refs/props
  }, [activeMembers]);

  const handleMapClickForRDV = useCallback(async ({ lat, lng }) => {
    // Coordinates right away, then a human name: a named place within 50 m first
    // (stadium, café, monument…), else the street from reverse geocoding.
    setTempRDVPoint({ lat, lng, name: `📍 ${lat.toFixed(5)}, ${lng.toFixed(5)}` });
    const name = (await nearbyPlaceName(lat, lng)) || (await reverseGeocode(lat, lng));
    if (name) setTempRDVPoint((p) => (p && p.lat === lat && p.lng === lng ? { lat, lng, name } : p));
  }, []);

  const strayMembers = useMemo(() => activeMembers.filter(m => {
    if (m.isYou || m.lat == null || m.lng == null || you?.lat == null) return false;
    return haversineMeters(you.lat, you.lng, m.lat, m.lng) > STRAY_DISTANCE_M;
  }), [activeMembers, you]);
  const strayMemberIds = useMemo(() => new Set(strayMembers.map(m => m.id)), [strayMembers]);

  async function handleAcceptRegroup(alertSender) {
    dismissRegroup();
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
  // "Quitter": stop sharing and delete my data from the group (my position and my
  // messages). If the network is down, leave anyway: the 24 h TTL erases the rest.
  const [leaving, setLeaving] = useState(false);
  const handleExplicitLeave = async () => {
    if (leaving) return;
    setLeaving(true);
    const uidNow = myUid.current;
    if (uidNow && sessionId) {
      try {
        await Promise.race([
          deleteMyData(sessionId, uidNow),
          new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), 8000)),
        ]);
      } catch (err) {
        console.warn("Could not delete my data now:", err);
        try {
          sessionStorage.setItem("rifqa-leave-notice", "Vos données n'ont pas pu être supprimées maintenant (hors ligne) : elles seront effacées automatiquement sous 24 h.");
        } catch { /* nothing more we can do */ }
      }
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
    // Asked here, right after a tap (browsers ignore prompts without a user gesture).
    // Android 13+ also needs it for the permanent "sharing" notification.
    await requestNotificationPermission();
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

      {/* Offline: Firestore keeps writes and sends them when the network is back */}
      {(!online || fbStatus === "error") && (
        <div role="alert" style={{
          position: "absolute", top: 58, left: 0, right: 0, zIndex: 770,
          background: "#B45309", color: "#fff", padding: "8px 14px", fontSize: 12, fontWeight: 700,
          textAlign: "center",
        }}>
          {fbStatus === "error"
            ? "Connexion au serveur impossible. Vérifiez votre réseau, puis rouvrez RIFQA."
            : "Hors ligne : votre position et vos messages partiront dès le retour du réseau. Les autres membres peuvent sembler figés."}
        </div>
      )}

      {/* Website: location refused in the browser */}
      {!isNative && locationConsent && geo.status === "denied" && (
        <div role="alert" style={{
          position: "absolute", top: 64, left: 12, right: 12, zIndex: 760,
          background: "var(--surface)", border: "1px solid var(--danger)", borderRadius: 16,
          padding: "12px 14px", display: "flex", alignItems: "center", gap: 10, color: "var(--text)",
          fontSize: 13, boxShadow: "0 8px 30px rgba(0,0,0,0.35)",
        }}>
          <span style={{ flex: 1 }}>
            <strong>Localisation bloquée</strong> : votre groupe ne vous voit pas. Touchez le cadenas 🔒 dans la barre
            d'adresse › Autorisations › Position › Autoriser, puis Réessayer.
          </span>
          <button onClick={() => setGeoRetry((n) => n + 1)} style={{
            border: "none", borderRadius: 10, padding: "8px 12px", background: "var(--accent)",
            color: "#fff", fontWeight: 700, fontSize: 12, cursor: "pointer", whiteSpace: "nowrap",
          }}>
            Réessayer
          </button>
        </div>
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

      {/* Website only: sharing stops when the phone locks */}
      {showScreenNotice && locationConsent && !isPickingRDV && (
        <div role="status" style={{
          position: "absolute", top: strayMembers.length > 0 ? 112 : 64, left: 12, right: 12, zIndex: 740,
          background: "var(--surface)", border: "1px solid var(--accent2)", borderRadius: 14,
          padding: "10px 12px", display: "flex", alignItems: "center", gap: 10, color: "var(--text)",
          fontSize: 12, lineHeight: 1.4, boxShadow: "0 8px 24px rgba(0,0,0,0.25)",
        }}>
          <span aria-hidden="true" style={{ fontSize: 18 }}>🔆</span>
          <span style={{ flex: 1 }}>
            <strong>Gardez l'écran allumé</strong> : sur le site, le partage de position s'arrête quand le téléphone se verrouille.
            {screenHeld ? " L'écran reste allumé tant que RIFQA est ouvert." : ""} L'app Android, elle, continue écran verrouillé.
          </span>
          <button onClick={hideScreenNotice} aria-label="Masquer ce message" style={{
            background: "transparent", border: "none", color: "var(--text-dim)", fontSize: 18, cursor: "pointer", padding: 4,
          }}>✕</button>
        </div>
      )}

      {/* Toast / Banners */}
      {pingToast && <Toast message={pingToast} onDone={() => setPingToast(null)} />}
      
      {/* Regroup Urgent Modal */}
      {regroupAlert && (
        <RegroupModal
          alertData={regroupAlert}
          members={visibleMembers}
          onAcceptRegroup={handleAcceptRegroup}
          onDismiss={dismissRegroup}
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
          members={visibleMembers}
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
        {viewMode === "radar" && (
          <Suspense fallback={null}>
            <RadarView members={activeMembers} />
          </Suspense>
        )}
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
          members={visibleMembers}
          now={now}
          batterySaver={batterySaver}
          onToggleBatterySaver={toggleBatterySaver}
          you={you}
          geoStatus={geo.status}
          sharingPaused={sharingPaused}
          onToggleSharing={() => setSharingPaused((p) => !p)}
          leaving={leaving}
          geoAccuracy={geo.accuracy}
          sessionId={sessionId}
          meetingPoint={meetingPoint}
          myUid={myUid.current}
          onPing={async (targetUid) => {
            if (!(await sendPing(targetUid))) setPingToast("⚠️ Ping non envoyé. Vérifiez votre connexion.");
          }}
          onRegroup={async () => {
            if (!(await triggerRegroup())) setPingToast("⚠️ Alerte non envoyée. Vérifiez votre connexion et réessayez.");
          }}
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
