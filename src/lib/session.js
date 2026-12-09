// Session (group) identifiers.
//
// A session id is the only thing protecting a group's live locations, so it must
// be hard to guess: 10 random characters from the Web Crypto API over a 32-letter
// alphabet (50 bits of entropy), with nothing derived from the user's name.
// Codes are shown grouped ("K7M2-Q9XW-4C"); dashes and case are ignored on input.

const ALPHABET = "abcdefghijkmnpqrstuvwxyz23456789"; // no 0/o/1/l: easy to read aloud
export const SESSION_ID_PATTERN = /^[a-z0-9-]{4,64}$/;

export function randomToken(length = 10, cryptoImpl = globalThis.crypto) {
  const bytes = new Uint8Array(length);
  cryptoImpl.getRandomValues(bytes);
  let out = "";
  for (const b of bytes) out += ALPHABET[b % ALPHABET.length];
  return out;
}

/** A new group code: 10 random characters, nothing derived from the user. */
export function createSessionId() {
  return randomToken(10);
}

/** "k7m2q9xw4c" → "K7M2-Q9XW-4C", easier to read aloud or type. */
export function formatSessionCode(id) {
  const upper = (id || "").toUpperCase();
  return /^[A-Z0-9]{10}$/.test(upper) ? upper.replace(/(.{4})(?=.)/g, "$1-") : upper;
}

/** Normalises a code typed or pasted by the user (also accepts a full invite link). */
export function normalizeSessionCode(input) {
  let code = (input || "").trim();
  try {
    const fromUrl = new URL(code).searchParams.get("s");
    if (fromUrl) code = fromUrl;
  } catch {
    // not a URL: keep as typed
  }
  code = code.toLowerCase().replace(/\s+/g, "");
  // Codes created by this version are 10 letters/digits shown as XXXX-XXXX-XX:
  // drop the display dashes. Older ids (e.g. "dc-10-mcgyh") keep theirs.
  const compact = code.replace(/-/g, "");
  return /^[a-z2-9]{10}$/.test(compact) && /^[a-z2-9-]+$/.test(code) && code.split("-").every((p) => p.length <= 4) ? compact : code;
}

export function isValidSessionId(id) {
  return SESSION_ID_PATTERN.test(id || "");
}
