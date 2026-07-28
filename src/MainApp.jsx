import React, { useState, useEffect, useRef, useCallback } from "react";
import {
  db, auth, signInAnonymously, onAuthStateChanged,
  doc, setDoc, addDoc, deleteDoc, updateDoc, arrayUnion, arrayRemove, onSnapshot, collection, serverTimestamp
} from "./config/firebase.js";
import { useGeoLocation } from "./hooks/useGeoLocation.js";
import MapView from "./components/MapView.jsx";
import RadarView from "./components/RadarView.jsx";
import MemberSheet from "./components/MemberSheet.jsx";
import InviteModal from "./components/InviteModal.jsx";
import RDVPickerBar from "./components/RDVPickerBar.jsx";

// Color palette for members
const MEMBER_COLORS = [
  "#6366F1", "#10B981", "#F59E0B", "#EF4444",
  "#8B5CF6", "#EC4899", "#14B8A6", "#F97316"
];

const LANDMARKS = [
  { id: "oudayas",  name: "Kasbah des Oudayas",  note: "Forteresse historique au bord du Bouregreg", x: 37, y: 31 },
  { id: "hassan",   name: "Tour Hassan",          note: "Minaret emblématique du 12ème siècle", x: 69, y: 51 },
  { id: "chellah",  name: "Chellah",              note: "Nécropole mérinide — facile à trouver", x: 80, y: 89 },
  { id: "consuls",  name: "Rue des Consuls",      note: "Rue principale de la médina — point de rencontre idéal", x: 49, y: 50 },
];

function playPingSound() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain); gain.connect(ctx.destination);
    osc.type = "sine";
    osc.frequency.setValueAtTime(660, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(1320, ctx.currentTime + 0.12);
    gain.gain.setValueAtTime(0.6, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.5);
    osc.start(); osc.stop(ctx.currentTime + 0.5);
  } catch (_) {}
  if (navigator.vibrate) navigator.vibrate([80, 40, 80, 40, 160]);
}

function Toast({ message, onDone }) {
  useEffect(() => {
    const t = setTimeout(onDone, 4000);
    return () => clearTimeout(t);
  }, []);
  return (
    <div style={{
      position: "fixed", top: 20, left: "50%", zIndex: 9999,
      transform: "translateX(-50%)",
      background: "rgba(10,10,15,0.95)", backdropFilter: "blur(16px)",
      border: "1px solid var(--border2)", borderRadius: 99,
      padding: "12px 22px", fontWeight: 600, fontSize: 13,
      color: "var(--text)", boxShadow: "0 8px 32px rgba(0,0,0,0.5)",
      display: "flex", alignItems: "center", gap: 10,
      animation: "ping-enter 0.3s cubic-bezier(0.22,1,0.36,1)",
      whiteSpace: "nowrap"
    }}>
      🔔 {message}
    </div>
  );
}

function RegroupBanner({ name, onDismiss }) {
  useEffect(() => {
    const t = setTimeout(onDismiss, 8000);
    return () => clearTimeout(t);
  }, []);
  return (
    <div style={{
      position: "fixed", top: 0, left: 0, right: 0, zIndex: 8999,
      background: "linear-gradient(135deg, #DC2626, #B91C1C)",
      padding: "14px 24px",
      display: "flex", alignItems: "center", justifyContent: "space-between",
      boxShadow: "0 4px 20px rgba(220,38,38,0.4)",
      animation: "fadeUp 0.3s ease"
    }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <span style={{ fontSize: 22 }}>🚨</span>
        <div>
          <div style={{ fontWeight: 800, color: "white", fontSize: 14 }}>REGROUPEMENT DEMANDÉ</div>
          <div style={{ color: "rgba(255,255,255,0.7)", fontSize: 12 }}>{name} demande à tout le groupe de se regrouper</div>
        </div>
      </div>
      <button onClick={onDismiss} style={{
        background: "rgba(255,255,255,0.15)", border: "none", borderRadius: 8,
        color: "white", padding: "6px 12px", fontWeight: 600, fontSize: 12
      }}>
        OK
      </button>
    </div>
  );
}

export default function App({ sessionId, userName, onLeave }) {
  const geo = useGeoLocation();
  const myUid = useRef(null);
  const [fbStatus, setFbStatus] = useState("connecting");
  const [members, setMembers] = useState([]);
  const [showInvite, setShowInvite] = useState(false);
  const [regroupAlert, setRegroupAlert] = useState(null);
  const [pingToast, setPingToast] = useState(null);
  const [meetingPoint, setMeetingPoint] = useState(null);
  const [proposals, setProposals] = useState([]);
  const [isPickingRDV, setIsPickingRDV] = useState(false);
  const [tempRDVPoint, setTempRDVPoint] = useState(null);
  const [viewMode, setViewMode] = useState("map");

  // ── Auth ────────────────────────────────────────────────────────────────────
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      if (u) { myUid.current = u.uid; setFbStatus("online"); }
    });
    signInAnonymously(auth).catch(() => setFbStatus("error"));
    return unsub;
  }, []);

  // ── Stable ref for GPS (avoid interval restarts on every GPS tick) ──────────
  const geoRef = useRef(geo);
  useEffect(() => { geoRef.current = geo; }, [geo]);

  // ── Write my position every 4s ─────────────────────────────────────────────
  useEffect(() => {
    if (fbStatus !== "online") return;
    const uid = myUid.current;
    if (!uid) return;

    const colorIdx = uid.charCodeAt(0) % MEMBER_COLORS.length;
    const color = MEMBER_COLORS[colorIdx];

    const writePosition = () => {
      const g = geoRef.current;
      setDoc(doc(db, "sessions", sessionId, "members", uid), {
        uid, name: userName, color,
        lat: g.lat ?? null,
        lng: g.lng ?? null,
        accuracy: g.accuracy ?? null,
        gpsLive: g.status === "live",
        online: true,
        updatedAt: serverTimestamp(),
      }, { merge: true }).catch(console.error);
    };

    // Write immediately then every 4 seconds
    writePosition();
    const interval = setInterval(writePosition, 4000);

    return () => {
      clearInterval(interval);
    };
  }, [fbStatus, sessionId, userName]);

  // ── Listen to members ───────────────────────────────────────────────────────
  useEffect(() => {
    if (!sessionId) return;
    const unsub = onSnapshot(
      collection(db, "sessions", sessionId, "members"),
      (snap) => {
        const list = snap.docs
          .map(d => d.data())
          .filter(m => m && m.online !== false)
          .map(m => ({ ...m, id: m.uid || d.id, isYou: m.uid === myUid.current }));
        setMembers(list);
      },
      (err) => {
        console.error("Firestore error:", err);
      }
    );
    return unsub;
  }, [sessionId]);

  // ── Regroup listener ────────────────────────────────────────────────────────
  useEffect(() => {
    const ref = doc(db, "sessions", sessionId, "meta", "regroup");
    const unsub = onSnapshot(ref, (snap) => {
      if (!snap.exists()) return;
      const d = snap.data();
      if (d.active && d.triggeredBy !== myUid.current) setRegroupAlert(d);
    });
    return unsub;
  }, [sessionId]);

  // ── Meeting Proposals listener (Multi-RDV + Voting system) ────────────────
  useEffect(() => {
    if (!sessionId) return;
    const ref = collection(db, "sessions", sessionId, "proposals");
    const unsub = onSnapshot(ref, (snap) => {
      const list = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      setProposals(list);

      // Compute leader proposal (most votes)
      if (list.length > 0) {
        const sorted = [...list].sort((a, b) => ((b.votes?.length || 0) - (a.votes?.length || 0)));
        const leader = sorted[0];
        setMeetingPoint({
          lat: leader.lat,
          lng: leader.lng,
          name: leader.name,
          setBy: leader.proposedBy,
          votesCount: leader.votes?.length || 0,
          proposalId: leader.id,
        });
      } else {
        setMeetingPoint(null);
      }
    });
    return unsub;
  }, [sessionId]);

  // ── Ping listener ───────────────────────────────────────────────────────────
  useEffect(() => {
    const ref = doc(db, "sessions", sessionId, "meta", "ping");
    const unsub = onSnapshot(ref, (snap) => {
      if (!snap.exists()) return;
      const d = snap.data();
      if (d.to === myUid.current && Date.now() - d.ts < 5000) {
        playPingSound();
        setPingToast(`${d.from} vous cherche !`);
      }
    });
    return unsub;
  }, [sessionId]);

  function triggerRegroup() {
    const ref = doc(db, "sessions", sessionId, "meta", "regroup");
    setDoc(ref, {
      active: true, triggeredBy: myUid.current,
      triggeredByName: userName, triggeredAt: serverTimestamp(),
    }).then(() => setTimeout(() => setDoc(ref, { active: false }, { merge: true }), 8000));
  }

  function sendPing(targetUid) {
    setDoc(doc(db, "sessions", sessionId, "meta", "ping"), {
      to: targetUid, from: userName, ts: Date.now()
    }).catch(console.error);
  }

  async function handleAddProposal(place) {
    const uid = myUid.current;
    if (!uid) return;
    try {
      await addDoc(collection(db, "sessions", sessionId, "proposals"), {
        lat: place.lat,
        lng: place.lng,
        name: place.name ?? place.displayName ?? "Point de RDV",
        proposedBy: userName,
        proposedByUid: uid,
        votes: [uid],
        createdAt: serverTimestamp(),
      });
    } catch (e) {
      console.error("Error adding proposal:", e);
    }
    setIsPickingRDV(false);
    setTempRDVPoint(null);
  }

  async function handleToggleVote(proposalId) {
    const uid = myUid.current;
    if (!uid) return;
    const prop = proposals.find(p => p.id === proposalId);
    if (!prop) return;
    const hasVoted = prop.votes?.includes(uid);
    const ref = doc(db, "sessions", sessionId, "proposals", proposalId);
    try {
      if (hasVoted) {
        await updateDoc(ref, { votes: arrayRemove(uid) });
      } else {
        await updateDoc(ref, { votes: arrayUnion(uid) });
      }
    } catch (e) {
      console.error("Error toggling vote:", e);
    }
  }

  async function handleDeleteProposal(proposalId) {
    try {
      await deleteDoc(doc(db, "sessions", sessionId, "proposals", proposalId));
    } catch (e) {
      console.error("Error deleting proposal:", e);
    }
  }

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
    } catch (_) {
      // Keep the coordinate fallback already set above
    }
  }, []);

  function clearMeetingPoint() {
    const ref = doc(db, "sessions", sessionId, "meta", "meetingPoint");
    setDoc(ref, { cleared: true, lat: null, lng: null }).catch(console.error);
    setMeetingPoint(null);
  }

  const you = members.find(m => m.isYou);

  const handleExplicitLeave = () => {
    if (myUid.current && sessionId) {
      setDoc(
        doc(db, "sessions", sessionId, "members", myUid.current),
        { online: false, updatedAt: serverTimestamp() },
        { merge: true }
      ).catch(() => {});
    }
    onLeave();
  };

  return (
    <div style={{ width: "100vw", height: "100vh", position: "relative", overflow: "hidden" }}>
      {/* Toast / Banners */}
      {pingToast && <Toast message={pingToast} onDone={() => setPingToast(null)} />}
      {regroupAlert && <RegroupBanner name={regroupAlert.triggeredByName} onDismiss={() => setRegroupAlert(null)} />}

      {/* Fullscreen View */}
      <div style={{ position: "absolute", inset: 0 }}>
        {viewMode === "map" ? (
          <MapView
            members={members}
            meetingPoint={meetingPoint}
            proposals={proposals}
            myUid={myUid.current}
            isPickingRDV={isPickingRDV}
            tempRDVPoint={tempRDVPoint}
            onMapClick={handleMapClickForRDV}
            onVote={handleToggleVote}
          />
        ) : (
          <RadarView members={members} />
        )}
      </div>

      {/* Top bar (floating) */}
      {!isPickingRDV && (
        <div style={{
          position: "absolute", top: 0, left: 0, right: 0, zIndex: 600,
          padding: "16px 20px",
          display: "flex", alignItems: "center", justifyContent: "space-between",
          background: "linear-gradient(to bottom, rgba(10,10,15,0.9) 0%, transparent 100%)",
          backdropFilter: "blur(4px)"
        }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div style={{
              width: 36, height: 36, borderRadius: 10,
              background: "linear-gradient(135deg, #6366F1, #8B5CF6)",
              display: "flex", alignItems: "center", justifyContent: "center",
              boxShadow: "0 0 20px rgba(99,102,241,0.35)"
            }}>
              <svg width="18" height="18" viewBox="0 0 32 32" fill="none">
                <circle cx="16" cy="16" r="5" fill="white" />
                <circle cx="16" cy="16" r="9" fill="none" stroke="white" strokeWidth="1.5" strokeDasharray="3 3" opacity="0.7" />
              </svg>
            </div>
            <div>
              <div style={{ fontWeight: 800, fontSize: 16, color: "white", letterSpacing: "-0.01em" }}>RIFQA</div>
              <div style={{
                fontSize: 10, color: "rgba(255,255,255,0.5)",
                display: "flex", alignItems: "center", gap: 4
              }}>
                <div style={{
                  width: 6, height: 6, borderRadius: "50%",
                  background: fbStatus === "online" ? "#10B981" : "#6366F1",
                  boxShadow: fbStatus === "online" ? "0 0 6px #10B981" : "none"
                }} />
                {fbStatus === "online" ? `${members.length} membre${members.length > 1 ? "s" : ""}` : "Connexion…"}
              </div>
            </div>
          </div>

          {/* View Toggle */}
          <div style={{ display: "flex", background: "rgba(255,255,255,0.15)", borderRadius: 14, padding: 4, backdropFilter: "blur(10px)", border: "1px solid rgba(255,255,255,0.1)" }}>
            <button onClick={() => setViewMode("map")} style={{
              background: viewMode === "map" ? "white" : "transparent",
              color: viewMode === "map" ? "#111" : "white",
              border: "none", borderRadius: 10, padding: "6px 14px", fontSize: 13, fontWeight: 700, transition: "all 0.2s"
            }}>Carte</button>
            <button onClick={() => setViewMode("radar")} style={{
              background: viewMode === "radar" ? "white" : "transparent",
              color: viewMode === "radar" ? "#111" : "white",
              border: "none", borderRadius: 10, padding: "6px 14px", fontSize: 13, fontWeight: 700, transition: "all 0.2s"
            }}>Radar</button>
          </div>
        </div>
      )}

      {/* Member Sheet (bottom drawer) */}
      {!isPickingRDV && (
        <MemberSheet
          members={members}
          you={you}
          geoStatus={geo.status}
          geoAccuracy={geo.accuracy}
          sessionId={sessionId}
          meetingPoint={meetingPoint}
          proposals={proposals}
          myUid={myUid.current}
          onPing={sendPing}
          onRegroup={triggerRegroup}
          onInvite={() => setShowInvite(true)}
          onSetMeetingPoint={() => setIsPickingRDV(true)}
          onVote={handleToggleVote}
          onDeleteProposal={handleDeleteProposal}
          onClearMeetingPoint={clearMeetingPoint}
          onLeave={handleExplicitLeave}
        />
      )}

      {/* Google Maps Style RDV Picker Overlay */}
      {isPickingRDV && (
        <RDVPickerBar
          tempPoint={tempRDVPoint}
          onSelectSearchResult={p => setTempRDVPoint(p)}
          onConfirm={handleAddProposal}
          onCancel={() => { setIsPickingRDV(false); setTempRDVPoint(null); }}
        />
      )}

      {/* Invite Modal */}
      {showInvite && <InviteModal sessionId={sessionId} onClose={() => setShowInvite(false)} />}
    </div>
  );
}
