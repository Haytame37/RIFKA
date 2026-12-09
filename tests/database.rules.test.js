import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";
import { assertFails, assertSucceeds, initializeTestEnvironment } from "@firebase/rules-unit-testing";
import { get, ref, serverTimestamp, set } from "firebase/database";

// Realtime Database rules for the optional instant presence (src/lib/rtdbPresence.js).
// Run with `npm run test:rules`.

let env;
const SID = "k7m2q9xw4c";
const entry = (online = true) => ({ online, lastChanged: serverTimestamp() });
const as = (uid) => env.authenticatedContext(uid).database();

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: "demo-rifka",
    database: { rules: readFileSync("database.rules.json", "utf8") },
  });
});

afterAll(() => env?.cleanup());
beforeEach(() => env.clearDatabase());

describe("presence", () => {
  it("signed-out visitors can neither read nor write", async () => {
    const db = env.unauthenticatedContext().database();
    await assertFails(get(ref(db, `presence/${SID}`)));
    await assertFails(set(ref(db, `presence/${SID}/eve`), entry()));
  });

  it("a user writes only their own entry", async () => {
    await assertSucceeds(set(ref(as("alice"), `presence/${SID}/alice`), entry()));
    await assertSucceeds(set(ref(as("alice"), `presence/${SID}/alice`), entry(false)));
    await assertFails(set(ref(as("alice"), `presence/${SID}/bob`), entry()));
  });

  it("rejects extra fields, wrong types and future timestamps", async () => {
    const mine = ref(as("alice"), `presence/${SID}/alice`);
    await assertFails(set(mine, { ...entry(), lat: 34.02 }));
    await assertFails(set(mine, { online: "yes", lastChanged: serverTimestamp() }));
    await assertFails(set(mine, { online: true, lastChanged: Date.now() + 3600e3 }));
    await assertFails(set(mine, { online: true }));
  });

  it("signed-in users can read one group's presence, never the whole tree", async () => {
    await assertSucceeds(get(ref(as("bob"), `presence/${SID}`)));
    await assertFails(get(ref(as("bob"), "presence")));
    await assertFails(get(ref(as("bob"), "/")));
    await assertFails(get(ref(as("bob"), "presence/BAD_ID!")));
  });
});
