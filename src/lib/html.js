// Leaflet tooltips and divIcons take raw HTML strings. Member names, meeting-point
// names and colours come from other users through Firestore, so they must be
// escaped or validated before being placed in that HTML.

const ESCAPES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };

export function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (c) => ESCAPES[c]);
}

const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;

export function safeColor(value, fallback = "#94A3B8") {
  return HEX_COLOR.test(value || "") ? value : fallback;
}
