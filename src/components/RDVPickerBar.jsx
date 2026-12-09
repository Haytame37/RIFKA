import { useState, useEffect } from "react";
import { searchPlaces, SEARCH_MIN_CHARS, SEARCH_DEBOUNCE_MS } from "../lib/maps.js";

export default function RDVPickerBar({ tempPoint, onSelectSearchResult, onConfirm, onComputeOptimalPoint, onCancel }) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState([]);
  const [isSearching, setIsSearching] = useState(false);
  const [activeTab, setActiveTab] = useState("search"); // "search" | "coords"
  const [manualLat, setManualLat] = useState("");
  const [manualLng, setManualLng] = useState("");
  const [manualName, setManualName] = useState("");
  const [customName, setCustomName] = useState("");

  useEffect(() => {
    if (tempPoint?.name) {
      setCustomName(tempPoint.name);
    }
  }, [tempPoint?.name, tempPoint?.lat, tempPoint?.lng]);

  const [searchError, setSearchError] = useState("");

  // Debounced, cached search (src/lib/maps.js respects the geocoder's rate limit)
  useEffect(() => {
    if (query.trim().length < SEARCH_MIN_CHARS) { setResults([]); setSearchError(""); return; }
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setIsSearching(true);
      setSearchError("");
      try {
        setResults(await searchPlaces(query, { signal: controller.signal }));
      } catch (err) {
        if (err?.name !== "AbortError") {
          setResults([]);
          setSearchError("Recherche indisponible. Vérifiez votre connexion ou touchez la carte.");
        }
      } finally {
        setIsSearching(false);
      }
    }, SEARCH_DEBOUNCE_MS);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [query]);

  const handlePickResult = (item) => {
    const { lat, lng, name } = item;
    onSelectSearchResult({ lat, lng, name });
    setResults([]);
    setQuery(name);
  };

  const handleManualSubmit = (e) => {
    e.preventDefault();
    const lat = parseFloat(manualLat);
    const lng = parseFloat(manualLng);
    if (!isNaN(lat) && !isNaN(lng)) {
      onSelectSearchResult({ lat, lng, name: manualName || `${lat.toFixed(5)}, ${lng.toFixed(5)}` });
    }
  };

  return (
    <div style={{
      pointerEvents: "none",
      position: "absolute",
      inset: 0,
      zIndex: 990,
      display: "flex",
      flexDirection: "column",
      justifyContent: "space-between",
      padding: "16px"
    }}>

      {/* ── TOP SEARCH CARD (Centered Floating Panel) ── */}
      <div style={{
        pointerEvents: "auto",
        width: "100%",
        maxWidth: 520,
        margin: "0 auto",
        display: "flex",
        flexDirection: "column",
        gap: 12
      }}>
        <div style={{
          background: "rgba(15, 18, 30, 0.95)",
          backdropFilter: "blur(24px)",
          WebkitBackdropFilter: "blur(24px)",
          border: "1px solid rgba(255, 255, 255, 0.18)",
          borderRadius: 20,
          boxShadow: "0 20px 50px rgba(0, 0, 0, 0.7), 0 0 30px rgba(99, 102, 241, 0.15)",
          overflow: "hidden"
        }}>
          {/* Header Bar */}
          <div style={{
            padding: "14px 18px",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            borderBottom: "1px solid rgba(255, 255, 255, 0.1)",
            background: "linear-gradient(90deg, rgba(99, 102, 241, 0.25), rgba(139, 92, 246, 0.15))"
          }}>
            <div style={{ fontWeight: 800, fontSize: 15, color: "#FFFFFF", display: "flex", alignItems: "center", gap: 9 }}>
              <span style={{ fontSize: 18 }}>📍</span> Proposed Point de RDV
            </div>

            {/* Mode Switcher Tabs */}
            <div style={{
              display: "flex",
              background: "rgba(0, 0, 0, 0.4)",
              padding: 3,
              borderRadius: 12,
              border: "1px solid rgba(255, 255, 255, 0.1)"
            }}>
              {[
                { id: "search", label: "🔍 Recherche" },
                { id: "coords", label: "📐 GPS" },
              ].map(t => (
                <button
                  key={t.id}
                  onClick={() => setActiveTab(t.id)}
                  style={{
                    padding: "6px 14px",
                    fontSize: 12,
                    fontWeight: 700,
                    border: "none",
                    borderRadius: 9,
                    cursor: "pointer",
                    background: activeTab === t.id ? "linear-gradient(135deg, #6366F1, #8B5CF6)" : "transparent",
                    color: activeTab === t.id ? "#FFFFFF" : "rgba(255, 255, 255, 0.6)",
                    boxShadow: activeTab === t.id ? "0 2px 10px rgba(99, 102, 241, 0.4)" : "none",
                    transition: "all 0.2s"
                  }}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          {/* Tab 1: Search Panel */}
          {activeTab === "search" && (
            <div style={{ padding: "12px 16px", display: "flex", flexDirection: "column", gap: 10 }}>
              {/* ⚡ Quick Auto Barycenter Button */}
              {onComputeOptimalPoint && (
                <button
                  type="button"
                  onClick={onComputeOptimalPoint}
                  style={{
                    width: "100%",
                    padding: "10px 14px",
                    borderRadius: 12,
                    border: "1px solid rgba(16, 185, 129, 0.4)",
                    background: "linear-gradient(135deg, rgba(16, 185, 129, 0.2), rgba(5, 150, 105, 0.2))",
                    color: "#34D399",
                    fontWeight: 800,
                    fontSize: 13,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 8,
                    cursor: "pointer",
                    boxShadow: "0 4px 14px rgba(16, 185, 129, 0.2)",
                    transition: "all 0.2s"
                  }}
                >
                  <span>⚡</span> Calculer Point Central Optimal (Barycentre)
                </button>
              )}
              <div style={{ position: "relative" }}>
                <input
                  type="text"
                  placeholder="Mosquée, café, place, adresse..."
                  value={query}
                  onChange={e => setQuery(e.target.value)}
                  style={{
                    width: "100%",
                    padding: "14px 44px 14px 44px",
                    background: "rgba(255, 255, 255, 0.07)",
                    border: "1.5px solid rgba(255, 255, 255, 0.15)",
                    borderRadius: 14,
                    color: "#FFFFFF",
                    fontSize: 15,
                    fontWeight: 500,
                    outline: "none",
                    boxSizing: "border-box",
                    transition: "all 0.2s"
                  }}
                  onFocus={e => {
                    e.target.style.borderColor = "#6366F1";
                    e.target.style.background = "rgba(255, 255, 255, 0.12)";
                  }}
                  onBlur={e => {
                    e.target.style.borderColor = "rgba(255, 255, 255, 0.15)";
                    e.target.style.background = "rgba(255, 255, 255, 0.07)";
                  }}
                />
                <span style={{ position: "absolute", left: 14, top: "50%", transform: "translateY(-50%)", fontSize: 18, opacity: 0.6 }}>🔍</span>
                {searchError && (
                  <div role="alert" style={{ marginTop: 8, fontSize: 12, color: "#FCA5A5" }}>{searchError}</div>
                )}
                {isSearching && (
                  <span style={{ position: "absolute", right: 14, top: "50%", transform: "translateY(-50%)", fontSize: 14, color: "#8B5CF6", animation: "spin 1s linear infinite" }}>
                    ⟳
                  </span>
                )}
                {query && !isSearching && (
                  <button
                    onClick={() => { setQuery(""); setResults([]); }}
                    style={{
                      position: "absolute", right: 12, top: "50%", transform: "translateY(-50%)",
                      background: "rgba(255,255,255,0.15)", border: "none", borderRadius: "50%",
                      width: 24, height: 24, color: "white", fontSize: 12, cursor: "pointer",
                      display: "flex", alignItems: "center", justifyContent: "center"
                    }}
                  >
                    ✕
                  </button>
                )}
              </div>

              {/* Search Results Dropdown */}
              {results.length > 0 && (
                <div style={{
                  marginTop: 10,
                  background: "rgba(10, 12, 22, 0.9)",
                  border: "1px solid rgba(255, 255, 255, 0.12)",
                  borderRadius: 14,
                  maxHeight: 230,
                  overflowY: "auto"
                }}>
                  {results.map((item, idx) => (
                    <button
                      type="button"
                      key={`${item.lat},${item.lng},${idx}`}
                      onClick={() => handlePickResult(item)}
                      style={{
                        width: "100%", textAlign: "left", background: "transparent", border: "none",
                        padding: "12px 16px",
                        borderBottom: idx < results.length - 1 ? "1px solid rgba(255,255,255,0.06)" : "none",
                        color: "white",
                        fontSize: 13,
                        fontWeight: 600,
                        cursor: "pointer",
                        display: "flex",
                        gap: 12,
                        alignItems: "center",
                        transition: "all 0.15s"
                      }}
                      onMouseEnter={e => e.currentTarget.style.background = "rgba(99, 102, 241, 0.25)"}
                      onMouseLeave={e => e.currentTarget.style.background = "transparent"}
                    >
                      <div style={{
                        width: 32, height: 32, borderRadius: 10,
                        background: "rgba(99, 102, 241, 0.2)",
                        border: "1px solid rgba(99, 102, 241, 0.4)",
                        display: "flex", alignItems: "center", justifyContent: "center",
                        fontSize: 15, flexShrink: 0
                      }}>
                        📍
                      </div>
                      <div style={{ overflow: "hidden", textOverflow: "ellipsis", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical" }}>
                        {item.displayName}
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Tab 2: Manual GPS Coordinates */}
          {activeTab === "coords" && (
            <form onSubmit={handleManualSubmit} style={{ padding: "14px 16px", display: "flex", flexDirection: "column", gap: 10 }}>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                <div>
                  <label style={{ fontSize: 11, color: "rgba(255,255,255,0.7)", display: "block", marginBottom: 5, fontWeight: 700 }}>Latitude</label>
                  <input
                    type="number" step="any" placeholder="Ex: 33.5731"
                    value={manualLat} onChange={e => setManualLat(e.target.value)}
                    style={{
                      width: "100%", padding: "11px 12px", background: "rgba(255,255,255,0.07)",
                      border: "1px solid rgba(255,255,255,0.15)", borderRadius: 10, color: "white",
                      fontSize: 14, outline: "none", boxSizing: "border-box"
                    }}
                  />
                </div>
                <div>
                  <label style={{ fontSize: 11, color: "rgba(255,255,255,0.7)", display: "block", marginBottom: 5, fontWeight: 700 }}>Longitude</label>
                  <input
                    type="number" step="any" placeholder="Ex: -7.5898"
                    value={manualLng} onChange={e => setManualLng(e.target.value)}
                    style={{
                      width: "100%", padding: "11px 12px", background: "rgba(255,255,255,0.07)",
                      border: "1px solid rgba(255,255,255,0.15)", borderRadius: 10, color: "white",
                      fontSize: 14, outline: "none", boxSizing: "border-box"
                    }}
                  />
                </div>
              </div>
              <input
                type="text" placeholder="Nom personnalisée du lieu (ex: Café Ensem)"
                value={manualName} onChange={e => setManualName(e.target.value)}
                style={{
                  width: "100%", padding: "11px 12px", background: "rgba(255,255,255,0.07)",
                  border: "1px solid rgba(255,255,255,0.15)", borderRadius: 10, color: "white",
                  fontSize: 14, outline: "none", boxSizing: "border-box"
                }}
              />
              <button
                type="submit"
                disabled={!manualLat || !manualLng}
                style={{
                  marginTop: 4, padding: "12px", borderRadius: 12, fontWeight: 700, fontSize: 14, border: "none",
                  background: (manualLat && manualLng) ? "linear-gradient(135deg, #6366F1, #8B5CF6)" : "rgba(255,255,255,0.1)",
                  color: (manualLat && manualLng) ? "white" : "rgba(255,255,255,0.4)", cursor: "pointer"
                }}
              >
                ✓ Appliquer les coordonnées
              </button>
            </form>
          )}
        </div>

        {/* Map Click Hint Pill */}
        <div style={{ textAlign: "center" }}>
          <span style={{
            display: "inline-flex", alignItems: "center", gap: 7,
            background: "rgba(10, 12, 24, 0.92)",
            backdropFilter: "blur(12px)",
            border: "1px solid rgba(99, 102, 241, 0.4)",
            borderRadius: 30,
            padding: "8px 18px", fontSize: 13, fontWeight: 700, color: "#E0E7FF",
            boxShadow: "0 8px 24px rgba(0,0,0,0.5)"
          }}>
            <span style={{ fontSize: 16 }}>🎯</span> Cliquez directement sur la carte pour choisir un point
          </span>
        </div>
      </div>

      {/* ── BOTTOM CONFIRMATION CARD (Centered Floating Panel) ── */}
      <div style={{
        pointerEvents: "auto",
        width: "100%",
        maxWidth: 520,
        margin: "0 auto 10px"
      }}>
        <div style={{
          background: "rgba(15, 18, 30, 0.95)",
          backdropFilter: "blur(24px)",
          WebkitBackdropFilter: "blur(24px)",
          border: "1px solid rgba(255, 255, 255, 0.18)",
          borderRadius: 20,
          padding: 16,
          boxShadow: "0 20px 50px rgba(0, 0, 0, 0.7), 0 0 30px rgba(99, 102, 241, 0.15)"
        }}>
          {tempPoint ? (
            <div style={{ display: "flex", alignItems: "center", gap: 14, marginBottom: 14 }}>
              <div style={{
                width: 44, height: 44, borderRadius: "50%",
                background: "linear-gradient(135deg, #EF4444, #DC2626)",
                display: "flex", alignItems: "center", justifyContent: "center",
                fontSize: 22, flexShrink: 0, boxShadow: "0 4px 16px rgba(239, 68, 68, 0.4)"
              }}>
                📍
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 10, color: "rgba(255, 255, 255, 0.5)", fontWeight: 700, textTransform: "uppercase", marginBottom: 3 }}>
                  Nom du lieu (modifiable) :
                </div>
                <input
                  type="text"
                  value={customName}
                  onChange={e => setCustomName(e.target.value)}
                  placeholder="Ex: Terrain de Basketball ENSEM"
                  style={{
                    width: "100%", padding: "7px 10px",
                    background: "rgba(255, 255, 255, 0.1)",
                    border: "1px solid rgba(99, 102, 241, 0.5)",
                    borderRadius: 10, color: "#FFFFFF", fontSize: 14,
                    fontWeight: 700, outline: "none", boxSizing: "border-box"
                  }}
                  onFocus={e => e.target.style.borderColor = "#8B5CF6"}
                  onBlur={e => e.target.style.borderColor = "rgba(99, 102, 241, 0.5)"}
                />
                <div style={{ fontSize: 11, color: "rgba(255, 255, 255, 0.55)", marginTop: 4, fontFamily: "monospace" }}>
                  GPS précis: {tempPoint.lat?.toFixed(5)}, {tempPoint.lng?.toFixed(5)}
                </div>
              </div>
            </div>
          ) : (
            <div style={{ textAlign: "center", color: "rgba(255, 255, 255, 0.5)", fontSize: 13, fontWeight: 600, padding: "8px 0 14px" }}>
              💡 Cliquez sur la carte ou recherchez un lieu ci-dessus
            </div>
          )}

          {/* Buttons */}
          <div style={{ display: "flex", gap: 12 }}>
            <button
              onClick={onCancel}
              style={{
                flex: 1, padding: "14px", borderRadius: 14, fontWeight: 700, fontSize: 14,
                background: "rgba(255, 255, 255, 0.08)", border: "1px solid rgba(255, 255, 255, 0.18)",
                color: "#FFFFFF", cursor: "pointer", transition: "all 0.15s"
              }}
              onMouseEnter={e => e.currentTarget.style.background = "rgba(255, 255, 255, 0.15)"}
              onMouseLeave={e => e.currentTarget.style.background = "rgba(255, 255, 255, 0.08)"}
            >
              Annuler
            </button>
            <button
              onClick={() => tempPoint && onConfirm({ ...tempPoint, name: customName || tempPoint.name })}
              disabled={!tempPoint}
              style={{
                flex: 2, padding: "14px", borderRadius: 14, fontWeight: 800, fontSize: 14, border: "none",
                background: tempPoint ? "linear-gradient(135deg, #6366F1, #8B5CF6)" : "rgba(255, 255, 255, 0.08)",
                color: tempPoint ? "#FFFFFF" : "rgba(255, 255, 255, 0.3)",
                cursor: tempPoint ? "pointer" : "not-allowed",
                boxShadow: tempPoint ? "0 4px 25px rgba(99, 102, 241, 0.5)" : "none",
                display: "flex", alignItems: "center", justifyContent: "center", gap: 8, transition: "all 0.15s"
              }}
              onMouseEnter={e => { if (tempPoint) e.currentTarget.style.transform = "scale(1.02)"; }}
              onMouseLeave={e => { if (tempPoint) e.currentTarget.style.transform = "scale(1)"; }}
            >
              <span>📍</span> Valider le RDV du Groupe
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
