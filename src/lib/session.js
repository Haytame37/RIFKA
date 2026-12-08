// Session (group) identifiers.
//
// A session id is the only thing protecting a group's live locations, so it must
// be hard to guess: a readable prefix plus 10 random characters from the Web
// Crypto API (~51 bits of entropy), instead of Math.random().

const ALPHABET = "abcdefghijkmnpqrstuvwxyz23456789"; // no 0/o/1/l: easy to read aloud
export const SESSION_ID_PATTERN = /^[a-z0-9-]{4,64}$/;

export function slugify(name) {
  return (name || "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 20);
}

export function randomToken(length = 10, cryptoImpl = globalThis.crypto) {
  const bytes = new Uint8Array(length);
  cryptoImpl.getRandomValues(bytes);
  let out = "";
  for (const b of bytes) out += ALPHABET[b % ALPHABET.length];
  return out;
}

export function createSessionId(name) {
  const prefix = slugify(name) || "group";
  return `${prefix}-${randomToken(10)}`;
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
  return code.toLowerCase().replace(/\s+/g, "-");
}

export function isValidSessionId(id) {
  return SESSION_ID_PATTERN.test(id || "");
}
