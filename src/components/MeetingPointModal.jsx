import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

// ── Nominatim search (OpenStreetMap, free, no key) ──────────────────────────
async function nominatimSearch(query) {
  const url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(query)}&format=json&limit=6&accept-language=fr&addressdetails=1`;
  const res = await fetch(url, { headers: { "Accept-Language": "fr" } });
  if (!res.ok) throw new Error("Nominatim error");
  return res.json();
}

// ── Mini embedded map for click-to-select ───────────────────────────────────
function PickerMap({ onPick, initialCenter }) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const markerRef = useRef(null);

  useEffect(() => {
    if (mapRef.current) return;

    const center = initialCenter ?? [34.0252, -6.834];
    const map = L.map(containerRef.current, {
      center,
      zoom: 14,
      zoomControl: true,
      attributionControl: false,
    });

    L.tileLayer("https://mt0.google.com/vt/lyrs=m&hl=fr&x={x}&y={y}&z={z}", {
      maxZoom: 20,
    }).addTo(map);

    map.on("click", (e) => {
      const { lat, lng } = e.latlng;
      if (markerRef.current) {
        markerRef.current.setLatLng([lat, lng]);
      } else {
        markerRef.current = L.marker([lat, lng], {
          icon: L.divIcon({
            className: "",
            html: `<div style="width:28px;height:28px;margin:-28px 0 0 -14px;background:linear-gradient(135deg,#6366F1,#8B5CF6);border:3px solid white;border-radius:50% 50% 50% 0;transform:rotate(-45deg);box-shadow:0 4px 16px rgba(99,102,241,0.6)"></div>`,
            iconSize: [0, 0],
          }),
        }).addTo(map);
      }
      onPick({ lat, lng, name: `${lat.toFixed(5)}, ${lng.toFixed(5)}` });
    });

    mapRef.current = map;
    return () => { map.remove(); mapRef.current = null; };
  }, []);

  return (
    <div style={{ position: "relative" }}>
      <div ref={containerRef} style={{ width: "100%", height: 260, borderRadius: 12, overflow: "hidden" }} />
      <div style={{
        position: "absolute", top: 8, left: "50%", transform: "translateX(-50%)",
        background: "rgba(10,10,15,0.85)", backdropFilter: "blur(8px)",
        border: "1px solid rgba(255,255,255,0.12)", borderRadius: 20,
        padding: "6px 14px", fontSize: 11, color: "rgba(255,255,255,0.7)",
        pointerEvents: "none", whiteSpace: "nowrap"
      }}>
        👆 Touchez la carte pour choisir un point
      </div>
    </div>
  );
}

// ── Search result item ───────────────────────────────────────────────────────
function SearchResult({ result, onSelect }) {
  const name = result.display_name?.split(",").slice(0, 2).join(", ") ?? "Lieu inconnu";
  const category = result.type ?? result.class ?? "";
  const emoji = categoryEmoji(result.class, result.type);

  return (
    <button
      onClick={() => onSelect({
        lat: parseFloat(result.lat),
        lng: parseFloat(result.lon),
        name: result.display_name?.split(",").slice(0, 3).join(", ") ?? name,
        displayName: name,
      })}
      style={{
        width: "100%", textAlign: "left",
        padding: "11px 14px", borderRadius: 12,
        background: "var(--surface2)", border: "1px solid var(--border)",
        color: "var(--text)", cursor: "pointer",
        display: "flex", alignItems: "center", gap: 10,
        transition: "all 0.15s", marginBottom: 6,
      }}
      onMouseEnter={e => { e.currentTarget.style.background = "rgba(99,102,241,0.12)"; e.currentTarget.style.borderColor = "rgba(99,102,241,0.4)"; }}
      onMouseLeave={e => { e.currentTarget.style.background = "var(--surface2)"; e.currentTarget.style.borderColor = "var(--border)"; }}
    >
      <span style={{ fontSize: 20, flexShrink: 0 }}>{emoji}</span>
      <div style={{ minWidth: 0 }}>
        <div style={{ fontWeight: 600, fontSize: 13, color: "var(--text)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{name}</div>
        {category && <div style={{ fontSize: 10, color: "var(--text-faint)", marginTop: 2, textTransform: "uppercase", letterSpacing: "0.05em" }}>{category}</div>}
      </div>
    </button>
  );
}

function categoryEmoji(cls, type) {
  if (cls === "amenity") {
    if (type === "place_of_worship") return "🕌";
    if (type === "restaurant" || type === "cafe") return "☕";
    if (type === "hospital") return "🏥";
    if (type === "school" || type === "university") return "🏫";
    if (type === "bank") return "🏦";
    return "📍";
  }
  if (cls === "tourism") return "🏛️";
  if (cls === "natural") return "🌿";
  if (cls === "highway") return "🛣️";
  if (cls === "place") return "🏙️";
  if (cls === "leisure") return "🌳";
  return "📍";
}

// ── Main Modal ───────────────────────────────────────────────────────────────
export default function MeetingPointModal({ sessionId, members, onConfirm, onClose }) {
  const [tab, setTab] = useState("search"); // "search" | "map" | "manual"
  const [query, setQuery] = useState("");
  const [results, setResults] = useState([]);
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState(null);
  const [selected, setSelected] = useState(null);
  const [manualLat, setManualLat] = useState("");
  const [manualLng, setManualLng] = useState("");
  const [manualName, setManualName] = useState("");

  // Compute group center for initial map position
  const membersWithGPS = members.filter(m => m.lat && m.lng);
  const centerLat = membersWithGPS.length > 0
    ? membersWithGPS.reduce((s, m) => s + m.lat, 0) / membersWithGPS.length
    : 34.0252;
  const centerLng = membersWithGPS.length > 0
    ? membersWithGPS.reduce((s, m) => s + m.lng, 0) / membersWithGPS.length
    : -6.834;

  // Debounced search
  useEffect(() => {
    if (query.length < 2) { setResults([]); return; }
    const timer = setTimeout(async () => {
      setIsSearching(true);
      setSearchError(null);
      try {
        const data = await nominatimSearch(query);
        setResults(data);
      } catch {
        setSearchError("Erreur de recherche. Vérifiez votre connexion.");
      } finally {
        setIsSearching(false);
      }
    }, 500);
    return () => clearTimeout(timer);
  }, [query]);

  function handleSelectResult(place) {
    setSelected(place);
    setResults([]);
    setQuery(place.displayName ?? place.name ?? "");
  }

  function handleManualConfirm() {
    const lat = parseFloat(manualLat);
    const lng = parseFloat(manualLng);
    if (isNaN(lat) || isNaN(lng)) return;
    setSelected({ lat, lng, name: manualName || `${lat.toFixed(5)}, ${lng.toFixed(5)}` });
  }

  function handleConfirm() {
    if (!selected) return;
    onConfirm(selected);
  }

  const TABS = [
    { id: "search", icon: "🔍", label: "Recherche" },
    { id: "map", icon: "🗺️", label: "Sur la carte" },
    { id: "manual", icon: "📐", label: "Coordonnées" },
  ];

  return (
    <div style={{
      position: "fixed", inset: 0, zIndex: 9000,
      display: "flex", alignItems: "flex-end", justifyContent: "center",
      background: "rgba(0,0,0,0.7)", backdropFilter: "blur(4px)",
      animation: "fadeIn 0.2s ease",
    }}>
      <div style={{
        width: "100%", maxWidth: 520,
        background: "var(--surface)", borderRadius: "24px 24px 0 0",
        border: "1px solid var(--border)", borderBottom: "none",
        boxShadow: "0 -16px 64px rgba(0,0,0,0.6)",
        animation: "slide-up 0.35s cubic-bezier(0.22,1,0.36,1)",
        maxHeight: "92vh", overflow: "hidden",
        display: "flex", flexDirection: "column",
      }}>
        {/* Handle bar */}
        <div style={{ display: "flex", justifyContent: "center", paddingTop: 12, paddingBottom: 4 }}>
          <div style={{ width: 36, height: 4, background: "var(--border2)", borderRadius: 99 }} />
        </div>

        {/* Header */}
        <div style={{ padding: "12px 20px 0", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div>
            <div style={{ fontWeight: 800, fontSize: 17, color: "var(--text)", display: "flex", alignItems: "center", gap: 8 }}>
              <span style={{ fontSize: 20 }}>📍</span>
              Choisir le Point de RDV
            </div>
            <div style={{ fontSize: 11, color: "var(--text-faint)", marginTop: 3 }}>
              Le point sera visible par tous les membres du groupe
            </div>
          </div>
          <button onClick={onClose} style={{
            width: 32, height: 32, borderRadius: "50%",
            background: "var(--surface2)", border: "1px solid var(--border)",
            color: "var(--text-faint)", fontSize: 18, display: "flex",
            alignItems: "center", justifyContent: "center", flexShrink: 0,
          }}>×</button>
        </div>

        {/* Tabs */}
        <div style={{ display: "flex", gap: 6, padding: "14px 20px 0" }}>
          {TABS.map(t => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              style={{
                flex: 1, padding: "8px 4px", borderRadius: 10, fontSize: 12, fontWeight: 700,
                background: tab === t.id ? "rgba(99,102,241,0.18)" : "var(--surface2)",
                border: tab === t.id ? "1px solid rgba(99,102,241,0.45)" : "1px solid var(--border)",
                color: tab === t.id ? "var(--accent2)" : "var(--text-dim)",
                transition: "all 0.18s", display: "flex", alignItems: "center",
                justifyContent: "center", gap: 5,
              }}
            >
              <span>{t.icon}</span> {t.label}
            </button>
          ))}
        </div>

        {/* Tab Content */}
        <div style={{ flex: 1, overflowY: "auto", padding: "16px 20px" }}>

          {/* ── SEARCH TAB ── */}
          {tab === "search" && (
            <div>
              <div style={{ position: "relative", marginBottom: 12 }}>
                <input
                  type="text"
                  placeholder="Ex: Tour Hassan, Mosquée, Stade…"
                  value={query}
                  onChange={e => { setQuery(e.target.value); setSelected(null); }}
                  autoFocus
                  style={{
                    width: "100%", padding: "12px 44px 12px 16px",
                    background: "var(--surface2)", border: "1px solid var(--border2)",
                    borderRadius: 12, color: "var(--text)", fontSize: 14,
                    outline: "none", boxSizing: "border-box",
                    transition: "border-color 0.2s",
                  }}
                  onFocus={e => e.target.style.borderColor = "rgba(99,102,241,0.5)"}
                  onBlur={e => e.target.style.borderColor = "var(--border2)"}
                />
                <span style={{
                  position: "absolute", right: 14, top: "50%", transform: "translateY(-50%)",
                  fontSize: 18, pointerEvents: "none",
                  opacity: isSearching ? 1 : 0.4,
                  animation: isSearching ? "spin 1s linear infinite" : "none",
                }}>
                  {isSearching ? "⟳" : "🔍"}
                </span>
              </div>

              {searchError && (
                <div style={{ padding: "10px 14px", background: "rgba(239,68,68,0.1)", border: "1px solid rgba(239,68,68,0.3)", borderRadius: 10, fontSize: 12, color: "#EF4444", marginBottom: 10 }}>
                  {searchError}
                </div>
              )}

              {results.map(r => (
                <SearchResult key={r.place_id} result={r} onSelect={handleSelectResult} />
              ))}

              {query.length >= 2 && !isSearching && results.length === 0 && !searchError && (
                <div style={{ textAlign: "center", padding: "24px 0", color: "var(--text-faint)", fontSize: 13 }}>
                  Aucun résultat pour « {query} »
                </div>
              )}

              {selected && (
                <SelectedPreview place={selected} onClear={() => { setSelected(null); setQuery(""); }} />
              )}
            </div>
          )}

          {/* ── MAP TAB ── */}
          {tab === "map" && (
            <div>
              <PickerMap
                initialCenter={[centerLat, centerLng]}
                onPick={place => setSelected(place)}
              />
              {selected && (
                <div style={{ marginTop: 12 }}>
                  <SelectedPreview place={selected} onClear={() => setSelected(null)} />
                </div>
              )}
            </div>
          )}

          {/* ── MANUAL COORDINATES TAB ── */}
          {tab === "manual" && (
            <div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginBottom: 10 }}>
                <div>
                  <label style={{ fontSize: 11, color: "var(--text-faint)", display: "block", marginBottom: 5, fontWeight: 600 }}>
                    LATITUDE
                  </label>
                  <input
                    type="number"
                    step="any"
                    placeholder="Ex: 33.5731"
                    value={manualLat}
                    onChange={e => { setManualLat(e.target.value); setSelected(null); }}
                    style={{
                      width: "100%", padding: "11px 12px",
                      background: "var(--surface2)", border: "1px solid var(--border2)",
                      borderRadius: 10, color: "var(--text)", fontSize: 14,
                      outline: "none", boxSizing: "border-box",
                    }}
                    onFocus={e => e.target.style.borderColor = "rgba(99,102,241,0.5)"}
                    onBlur={e => e.target.style.borderColor = "var(--border2)"}
                  />
                </div>
                <div>
                  <label style={{ fontSize: 11, color: "var(--text-faint)", display: "block", marginBottom: 5, fontWeight: 600 }}>
                    LONGITUDE
                  </label>
                  <input
                    type="number"
                    step="any"
                    placeholder="Ex: -7.5898"
                    value={manualLng}
                    onChange={e => { setManualLng(e.target.value); setSelected(null); }}
                    style={{
                      width: "100%", padding: "11px 12px",
                      background: "var(--surface2)", border: "1px solid var(--border2)",
                      borderRadius: 10, color: "var(--text)", fontSize: 14,
                      outline: "none", boxSizing: "border-box",
                    }}
                    onFocus={e => e.target.style.borderColor = "rgba(99,102,241,0.5)"}
                    onBlur={e => e.target.style.borderColor = "var(--border2)"}
                  />
                </div>
              </div>
              <div style={{ marginBottom: 12 }}>
                <label style={{ fontSize: 11, color: "var(--text-faint)", display: "block", marginBottom: 5, fontWeight: 600 }}>
                  NOM DU LIEU (optionnel)
                </label>
                <input
                  type="text"
                  placeholder="Ex: Entrée du centre commercial"
                  value={manualName}
                  onChange={e => setManualName(e.target.value)}
                  style={{
                    width: "100%", padding: "11px 12px",
                    background: "var(--surface2)", border: "1px solid var(--border2)",
                    borderRadius: 10, color: "var(--text)", fontSize: 14,
                    outline: "none", boxSizing: "border-box",
                  }}
                  onFocus={e => e.target.style.borderColor = "rgba(99,102,241,0.5)"}
                  onBlur={e => e.target.style.borderColor = "var(--border2)"}
                />
              </div>
              <button
                onClick={handleManualConfirm}
                disabled={!manualLat || !manualLng}
                style={{
                  width: "100%", padding: "11px", borderRadius: 10,
                  background: (!manualLat || !manualLng) ? "var(--surface2)" : "rgba(99,102,241,0.15)",
                  border: (!manualLat || !manualLng) ? "1px solid var(--border)" : "1px solid rgba(99,102,241,0.4)",
                  color: (!manualLat || !manualLng) ? "var(--text-faint)" : "var(--accent2)",
                  fontWeight: 700, fontSize: 13, transition: "all 0.2s",
                }}
              >
                ✓ Valider les coordonnées
              </button>
              {selected && (
                <div style={{ marginTop: 12 }}>
                  <SelectedPreview place={selected} onClear={() => setSelected(null)} />
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div style={{
          padding: "12px 20px 28px",
          borderTop: "1px solid var(--border)",
          display: "flex", gap: 10,
        }}>
          <button
            onClick={onClose}
            style={{
              flex: 1, padding: "13px", borderRadius: 14,
              background: "var(--surface2)", border: "1px solid var(--border)",
              color: "var(--text-dim)", fontWeight: 700, fontSize: 14,
            }}
          >
            Annuler
          </button>
          <button
            onClick={handleConfirm}
            disabled={!selected}
            style={{
              flex: 2, padding: "13px", borderRadius: 14,
              background: selected
                ? "linear-gradient(135deg, #6366F1, #8B5CF6)"
                : "var(--surface2)",
              border: selected ? "none" : "1px solid var(--border)",
              color: selected ? "white" : "var(--text-faint)",
              fontWeight: 800, fontSize: 14,
              boxShadow: selected ? "0 4px 20px rgba(99,102,241,0.4)" : "none",
              transition: "all 0.2s",
              display: "flex", alignItems: "center", justifyContent: "center", gap: 8,
            }}
          >
            <span>📍</span>
            Confirmer le RDV
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Selected place preview ───────────────────────────────────────────────────
function SelectedPreview({ place, onClear }) {
  return (
    <div style={{
      padding: "12px 14px", borderRadius: 12, marginTop: 4,
      background: "rgba(99,102,241,0.1)", border: "1px solid rgba(99,102,241,0.35)",
      display: "flex", alignItems: "center", gap: 12,
    }}>
      <span style={{ fontSize: 22 }}>✅</span>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontWeight: 700, fontSize: 13, color: "var(--text)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
          {place.displayName ?? place.name}
        </div>
        <div style={{ fontSize: 11, color: "var(--text-faint)", marginTop: 2 }}>
          {place.lat.toFixed(5)}, {place.lng.toFixed(5)}
        </div>
      </div>
      <button onClick={onClear} style={{
        background: "none", border: "none", color: "var(--text-faint)",
        fontSize: 18, cursor: "pointer", flexShrink: 0,
      }}>×</button>
    </div>
  );
}
