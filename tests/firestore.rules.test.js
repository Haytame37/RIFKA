import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";
import {
  assertFails, assertSucceeds, initializeTestEnvironment,
} from "@firebase/rules-unit-testing";
import {
  addDoc, arrayUnion, collection, collectionGroup, deleteDoc, doc, getDoc, getDocs,
  query, serverTimestamp, setDoc, updateDoc, where,
} from "firebase/firestore";

// Run with `npm run test:rules` (starts the Firestore emulator). Never touches real data.

const SID = "k7m2q9xw4c";       // alice's group
const OTHER = "p3t8v2n6hq";     // bob's group
const HOUR = 3600e3;
let env;

const as = (uid) => env.authenticatedContext(uid).firestore();
const anon = () => env.unauthenticatedContext().firestore();

const group = (ownerUid, extra = {}) => ({
  ownerUid, createdAt: serverTimestamp(), expiresAt: new Date(Date.now() + 24 * HOUR),
  closed: false, removed: [], ...extra,
});

const member = (uid, extra = {}) => ({
  uid, name: uid.toUpperCase(), color: "#6366F1",
  lat: 34.02, lng: -6.83, accuracy: 8, gpsLive: true, online: true,
  updatedAt: serverTimestamp(), ...extra,
});

const msg = (uid, extra = {}) => ({
  text: "J'arrive", uid, name: uid.toUpperCase(), color: "#10B981", type: "user", ts: serverTimestamp(), ...extra,
});

const memberRef = (db, sid, uid) => doc(db, "sessions", sid, "members", uid);

/** Writes data as an admin (rules off), to set up a situation. */
async function seed(fn) {
  await env.withSecurityRulesDisabled((ctx) => fn(ctx.firestore()));
}

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: "demo-rifka",
    firestore: { rules: readFileSync("firestore.rules", "utf8") },
  });
});

afterAll(() => env?.cleanup());

beforeEach(async () => {
  await env.clearFirestore();
  // alice owns SID and is in it; bob owns OTHER and is in it
  await assertSucceeds(setDoc(doc(as("alice"), "sessions", SID), group("alice")));
  await assertSucceeds(setDoc(memberRef(as("alice"), SID, "alice"), member("alice")));
  await assertSucceeds(setDoc(doc(as("bob"), "sessions", OTHER), group("bob")));
  await assertSucceeds(setDoc(memberRef(as("bob"), OTHER, "bob"), member("bob")));
});

describe("signed-out visitors", () => {
  it("cannot read or write anything", async () => {
    const db = anon();
    await assertFails(getDoc(doc(db, "sessions", SID)));
    await assertFails(getDoc(memberRef(db, SID, "alice")));
    await assertFails(getDocs(collection(db, "sessions", SID, "members")));
    await assertFails(getDocs(collection(db, "sessions", SID, "messages")));
    await assertFails(getDoc(doc(db, "sessions", SID, "meta", "meetingPoint")));
    await assertFails(setDoc(doc(db, "sessions", "newgroupxx"), group("eve")));
    await assertFails(setDoc(memberRef(db, SID, "eve"), member("eve")));
    await assertFails(addDoc(collection(db, "sessions", SID, "messages"), msg("eve")));
    await assertFails(setDoc(doc(db, "sessions", SID, "meta", "ping"), { pingId: 1 }));
  });
});

describe("groups", () => {
  it("nobody can list groups", async () => {
    await assertFails(getDocs(collection(as("alice"), "sessions")));
  });

  it("a signed-in user can read one group document to check an invite code", async () => {
    await assertSucceeds(getDoc(doc(as("mallory"), "sessions", SID)));
  });

  it("a group can only be created by its owner, open, with no removed members, for 24 h at most", async () => {
    const ref = doc(as("carol"), "sessions", "c4r0lgrp22");
    await assertFails(setDoc(ref, group("someone-else")));
    await assertFails(setDoc(ref, group("carol", { closed: true })));
    await assertFails(setDoc(ref, group("carol", { removed: ["x"] })));
    await assertFails(setDoc(ref, group("carol", { expiresAt: new Date(Date.now() + 7 * 24 * HOUR) })));
    await assertFails(setDoc(ref, group("carol", { isAdmin: true })));
    await assertSucceeds(setDoc(ref, group("carol")));
  });

  it("an existing group cannot be taken over by re-creating it", async () => {
    await assertFails(setDoc(doc(as("mallory"), "sessions", SID), group("mallory")));
  });

  it("only the owner can remove members or close the group, and cannot reopen it", async () => {
    await assertFails(updateDoc(doc(as("mallory"), "sessions", SID), { closed: true }));
    await assertFails(updateDoc(doc(as("alice"), "sessions", SID), { ownerUid: "mallory" }));
    await assertFails(updateDoc(doc(as("alice"), "sessions", SID), { expiresAt: new Date(Date.now() + 20 * HOUR) }));
    await assertSucceeds(updateDoc(doc(as("alice"), "sessions", SID), { removed: arrayUnion("mallory") }));
    await assertSucceeds(updateDoc(doc(as("alice"), "sessions", SID), { closed: true }));
    await assertFails(updateDoc(doc(as("alice"), "sessions", SID), { closed: false }));
  });

  it("a removed member cannot be un-removed", async () => {
    await seed((db) => updateDoc(doc(db, "sessions", SID), { removed: ["sara"] }));
    await assertFails(updateDoc(doc(as("alice"), "sessions", SID), { removed: [] }));
  });
});

describe("joining (member documents)", () => {
  it("a signed-in user can join an open group by writing their own member doc", async () => {
    await assertSucceeds(setDoc(memberRef(as("sara"), SID, "sara"), member("sara")));
  });

  it("cannot write another uid's member doc", async () => {
    await assertFails(setDoc(memberRef(as("sara"), SID, "alice"), member("alice")));
    await assertFails(setDoc(memberRef(as("sara"), SID, "sara"), member("sara", { uid: "alice" })));
  });

  it("cannot join a group that does not exist, is closed, has expired, or removed you", async () => {
    await assertFails(setDoc(memberRef(as("sara"), "n0tag0up22", "sara"), member("sara")));

    await seed((db) => updateDoc(doc(db, "sessions", SID), { removed: ["sara"] }));
    await assertFails(setDoc(memberRef(as("sara"), SID, "sara"), member("sara")));

    await seed((db) => updateDoc(doc(db, "sessions", OTHER), { expiresAt: new Date(Date.now() - 1000) }));
    await assertFails(setDoc(memberRef(as("sara"), OTHER, "sara"), member("sara")));

    await seed((db) => updateDoc(doc(db, "sessions", SID), { closed: true, removed: [] }));
    await assertFails(setDoc(memberRef(as("sara"), SID, "sara"), member("sara")));
  });

  it("a removed member can no longer update their position", async () => {
    await setDoc(memberRef(as("sara"), SID, "sara"), member("sara"));
    await seed((db) => updateDoc(doc(db, "sessions", SID), { removed: ["sara"] }));
    await assertFails(setDoc(memberRef(as("sara"), SID, "sara"), member("sara", { lat: 34.03 })));
  });

  it("rejects extra fields, invalid coordinates, unsafe colours and long names", async () => {
    const ref = memberRef(as("sara"), SID, "sara");
    await assertFails(setDoc(ref, member("sara", { isAdmin: true })));
    await assertFails(setDoc(ref, member("sara", { lat: 123 })));
    await assertFails(setDoc(ref, member("sara", { lng: -181 })));
    await assertFails(setDoc(ref, member("sara", { lat: "34" })));
    await assertFails(setDoc(ref, member("sara", { color: '"><img src=x onerror=alert(1)>' })));
    await assertFails(setDoc(ref, member("sara", { name: "x".repeat(31) })));
    await assertFails(setDoc(ref, member("sara", { name: "" })));
    await assertFails(setDoc(ref, member("sara", { online: "yes" })));
    await assertFails(setDoc(ref, member("sara", { updatedAt: new Date(0) })));
  });

  it("accepts paused sharing and battery saver flags, typed as booleans", async () => {
    const ref = memberRef(as("sara"), SID, "sara");
    await assertSucceeds(setDoc(ref, member("sara", { lat: null, lng: null, paused: true, saver: true })));
    await assertFails(setDoc(ref, member("sara", { paused: "yes" })));
  });

  it("accepts a member without GPS yet, and a 24 h expiry but not one of weeks", async () => {
    const ref = memberRef(as("sara"), SID, "sara");
    await assertSucceeds(setDoc(ref, member("sara", { lat: null, lng: null })));
    await assertSucceeds(setDoc(ref, member("sara", { expiresAt: new Date(Date.now() + 24 * HOUR) })));
    await assertFails(setDoc(ref, member("sara", { expiresAt: new Date(Date.now() + 30 * 24 * HOUR) })));
  });

  it("rejects malformed group ids (path injection)", async () => {
    await assertFails(setDoc(memberRef(as("sara"), "UPPER_case!", "sara"), member("sara")));
  });

  it("members can mark themselves offline and leave; the owner can remove someone", async () => {
    await setDoc(memberRef(as("sara"), SID, "sara"), member("sara"));
    await assertSucceeds(setDoc(memberRef(as("sara"), SID, "sara"), { online: false, updatedAt: serverTimestamp() }, { merge: true }));
    await assertFails(deleteDoc(memberRef(as("mallory"), SID, "sara")));
    await assertSucceeds(deleteDoc(memberRef(as("alice"), SID, "sara"))); // owner
    await assertSucceeds(deleteDoc(memberRef(as("alice"), SID, "alice"))); // self
  });
});

describe("reading a group", () => {
  it("only members can read positions, chat and alerts", async () => {
    const outsider = as("mallory");
    await assertFails(getDocs(collection(outsider, "sessions", SID, "members")));
    await assertFails(getDoc(memberRef(outsider, SID, "alice")));
    await assertFails(getDocs(collection(outsider, "sessions", SID, "messages")));
    await assertFails(getDoc(doc(outsider, "sessions", SID, "meta", "meetingPoint")));

    const alice = as("alice");
    await assertSucceeds(getDocs(collection(alice, "sessions", SID, "members")));
    await assertSucceeds(getDocs(collection(alice, "sessions", SID, "messages")));
    await assertSucceeds(getDoc(doc(alice, "sessions", SID, "meta", "meetingPoint")));
  });

  it("a member of group A cannot read group B", async () => {
    const alice = as("alice");
    await assertFails(getDocs(collection(alice, "sessions", OTHER, "members")));
    await assertFails(getDocs(collection(alice, "sessions", OTHER, "messages")));
    await assertFails(getDoc(doc(alice, "sessions", OTHER, "meta", "regroup")));
  });

  it("nobody can scrape every group with a collection-group query", async () => {
    await assertFails(getDocs(collectionGroup(as("alice"), "members")));
    await assertFails(getDocs(collectionGroup(as("alice"), "messages")));
  });
});

describe("chat", () => {
  it("members can post with their own uid", async () => {
    await assertSucceeds(addDoc(collection(as("alice"), "sessions", SID, "messages"), msg("alice")));
    await assertSucceeds(addDoc(collection(as("alice"), "sessions", SID, "messages"), msg("alice", { type: "system" })));
  });

  it("outsiders cannot post", async () => {
    await assertFails(addDoc(collection(as("mallory"), "sessions", SID, "messages"), msg("mallory")));
  });

  it("cannot impersonate, send 501 characters, an empty text or an unknown type", async () => {
    const col = collection(as("alice"), "sessions", SID, "messages");
    await assertFails(addDoc(col, msg("alice", { uid: "bob" })));
    await assertSucceeds(addDoc(col, msg("alice", { text: "x".repeat(500) })));
    await assertFails(addDoc(col, msg("alice", { text: "x".repeat(501) })));
    await assertFails(addDoc(col, msg("alice", { text: "" })));
    await assertFails(addDoc(col, msg("alice", { type: "admin" })));
    await assertFails(addDoc(col, msg("alice", { ts: new Date(0) })));
  });

  it("messages cannot be edited; authors delete their own, the owner deletes any", async () => {
    await setDoc(memberRef(as("sara"), SID, "sara"), member("sara"));
    await setDoc(memberRef(as("omar"), SID, "omar"), member("omar"));
    const col = collection(as("sara"), "sessions", SID, "messages");
    const first = await addDoc(col, msg("sara"));
    const second = await addDoc(col, msg("sara"));
    await assertFails(updateDoc(doc(as("sara"), first.path), { text: "edited" }));
    await assertFails(deleteDoc(doc(as("omar"), first.path)));      // another member
    await assertFails(deleteDoc(doc(as("mallory"), first.path)));   // an outsider
    await assertSucceeds(deleteDoc(doc(as("sara"), first.path)));   // "leave and delete my data"
    await assertSucceeds(deleteDoc(doc(as("alice"), second.path))); // owner closing the group
  });

  it("a member can find their own messages to delete them", async () => {
    await setDoc(memberRef(as("sara"), SID, "sara"), member("sara"));
    await addDoc(collection(as("sara"), "sessions", SID, "messages"), msg("sara"));
    const q = query(collection(as("sara"), "sessions", SID, "messages"), where("uid", "==", "sara"));
    await assertSucceeds(getDocs(q));
  });

  it("no posting once the group is closed", async () => {
    await seed((db) => updateDoc(doc(db, "sessions", SID), { closed: true }));
    await assertFails(addDoc(collection(as("alice"), "sessions", SID, "messages"), msg("alice")));
  });
});

describe("meta: meeting point, regroup, ping", () => {
  const meetingPoint = (uid) => ({
    active: true, lat: 34.024, lng: -6.8228, name: "Tour Hassan", setBy: "ALICE", setByUid: uid,
    updatedAt: serverTimestamp(),
  });

  it("members can set and clear the meeting point", async () => {
    await assertSucceeds(setDoc(doc(as("alice"), "sessions", SID, "meta", "meetingPoint"), meetingPoint("alice")));
    await setDoc(memberRef(as("sara"), SID, "sara"), member("sara"));
    await assertSucceeds(setDoc(doc(as("sara"), "sessions", SID, "meta", "meetingPoint"), { active: false }, { merge: true }));
  });

  it("outsiders cannot read or move the meeting point", async () => {
    await assertFails(setDoc(doc(as("mallory"), "sessions", SID, "meta", "meetingPoint"), meetingPoint("mallory")));
    await assertFails(getDoc(doc(as("mallory"), "sessions", SID, "meta", "meetingPoint")));
  });

  it("a meeting point cannot be set in someone else's name", async () => {
    await assertFails(setDoc(doc(as("alice"), "sessions", SID, "meta", "meetingPoint"), meetingPoint("bob")));
  });

  it("regroup alerts must come from the caller", async () => {
    const ref = doc(as("alice"), "sessions", SID, "meta", "regroup");
    const alert = { id: Date.now(), active: true, triggeredByName: "ALICE", triggeredAt: serverTimestamp() };
    await assertSucceeds(setDoc(ref, { ...alert, triggeredBy: "alice" }));
    await assertFails(setDoc(ref, { ...alert, triggeredBy: "bob" }));
  });

  it("pings come from the caller and target members of the group only", async () => {
    await setDoc(memberRef(as("sara"), SID, "sara"), member("sara"));
    const ref = doc(as("alice"), "sessions", SID, "meta", "ping");
    const ping = { pingId: Date.now(), from: "ALICE", ts: Date.now() };
    await assertSucceeds(setDoc(ref, { ...ping, to: "sara", fromUid: "alice" }));
    await assertFails(setDoc(ref, { ...ping, to: "sara", fromUid: "sara" }));
    await assertFails(setDoc(ref, { ...ping, to: "stranger", fromUid: "alice" }));
  });

  it("unknown meta documents are rejected; only the owner deletes meta", async () => {
    await assertFails(setDoc(doc(as("alice"), "sessions", SID, "meta", "admin"), { anything: true }));
    await setDoc(doc(as("alice"), "sessions", SID, "meta", "meetingPoint"), meetingPoint("alice"));
    await setDoc(memberRef(as("sara"), SID, "sara"), member("sara"));
    await assertFails(deleteDoc(doc(as("sara"), "sessions", SID, "meta", "meetingPoint")));
    await assertSucceeds(deleteDoc(doc(as("alice"), "sessions", SID, "meta", "meetingPoint")));
  });
});
