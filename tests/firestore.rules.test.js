import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";
import {
  assertFails, assertSucceeds, initializeTestEnvironment,
} from "@firebase/rules-unit-testing";
import {
  addDoc, collection, collectionGroup, deleteDoc, doc, getDoc, getDocs, serverTimestamp, setDoc, updateDoc,
} from "firebase/firestore";

const SID = "dc-10-abcdefghjk";
let env;

const member = (uid, extra = {}) => ({
  uid, name: uid.toUpperCase(), color: "#6366F1",
  lat: 34.02, lng: -6.83, accuracy: 8, gpsLive: true, online: true,
  updatedAt: serverTimestamp(), ...extra,
});

const as = (uid) => env.authenticatedContext(uid).firestore();
const anon = () => env.unauthenticatedContext().firestore();

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: "demo-rifka",
    firestore: { rules: readFileSync("firestore.rules", "utf8") },
  });
});

afterAll(() => env?.cleanup());

beforeEach(async () => {
  await env.clearFirestore();
  // alice is already in the group
  await assertSucceeds(setDoc(doc(as("alice"), "sessions", SID, "members", "alice"), member("alice")));
});

describe("members", () => {
  it("a signed-in user can join a group by writing their own member doc", async () => {
    await assertSucceeds(setDoc(doc(as("bob"), "sessions", SID, "members", "bob"), member("bob")));
  });

  it("nobody can write someone else's position", async () => {
    await assertFails(setDoc(doc(as("bob"), "sessions", SID, "members", "alice"), member("alice")));
  });

  it("signed-out visitors can neither read nor write", async () => {
    await assertFails(getDoc(doc(anon(), "sessions", SID, "members", "alice")));
    await assertFails(setDoc(doc(anon(), "sessions", SID, "members", "eve"), member("eve")));
  });

  it("only members can read a group's positions", async () => {
    await assertFails(getDocs(collection(as("mallory"), "sessions", SID, "members")));
    await assertSucceeds(getDocs(collection(as("alice"), "sessions", SID, "members")));
  });

  it("nobody can scrape every group's positions with a collection-group query", async () => {
    await assertFails(getDocs(collectionGroup(as("alice"), "members")));
  });

  it("rejects unexpected fields, invalid coordinates, HTML colours and long names", async () => {
    const ref = doc(as("bob"), "sessions", SID, "members", "bob");
    await assertFails(setDoc(ref, member("bob", { isAdmin: true })));
    await assertFails(setDoc(ref, member("bob", { lat: 123 })));
    await assertFails(setDoc(ref, member("bob", { color: '"><img src=x onerror=alert(1)>' })));
    await assertFails(setDoc(ref, member("bob", { name: "x".repeat(41) })));
    await assertFails(setDoc(ref, member("bob", { updatedAt: new Date(0) })));
  });

  it("accepts a 24 h expiry but not one that keeps data for weeks", async () => {
    const ref = doc(as("bob"), "sessions", SID, "members", "bob");
    await assertSucceeds(setDoc(ref, member("bob", { expireAt: new Date(Date.now() + 24 * 3600e3) })));
    await assertFails(setDoc(ref, member("bob", { expireAt: new Date(Date.now() + 30 * 24 * 3600e3) })));
  });

  it("accepts a member without GPS yet", async () => {
    await assertSucceeds(setDoc(doc(as("bob"), "sessions", SID, "members", "bob"), member("bob", { lat: null, lng: null })));
  });

  it("allows marking yourself offline and leaving", async () => {
    const ref = doc(as("alice"), "sessions", SID, "members", "alice");
    await assertSucceeds(setDoc(ref, { online: false, updatedAt: serverTimestamp() }, { merge: true }));
    await assertSucceeds(deleteDoc(ref));
  });

  it("rejects malformed session ids", async () => {
    await assertFails(setDoc(doc(as("bob"), "sessions", "UPPER_case!", "members", "bob"), member("bob")));
  });
});

describe("chat", () => {
  const msg = (uid, extra = {}) => ({
    text: "J'arrive", uid, name: uid.toUpperCase(), color: "#10B981", type: "user", ts: serverTimestamp(), ...extra,
  });

  it("members can post and read", async () => {
    await assertSucceeds(addDoc(collection(as("alice"), "sessions", SID, "messages"), msg("alice")));
    await assertSucceeds(getDocs(collection(as("alice"), "sessions", SID, "messages")));
  });

  it("outsiders cannot read or post", async () => {
    await assertFails(getDocs(collection(as("mallory"), "sessions", SID, "messages")));
    await assertFails(addDoc(collection(as("mallory"), "sessions", SID, "messages"), msg("mallory")));
  });

  it("cannot impersonate another member or send oversized messages", async () => {
    const col = collection(as("alice"), "sessions", SID, "messages");
    await assertFails(addDoc(col, msg("alice", { uid: "bob" })));
    await assertFails(addDoc(col, msg("alice", { text: "x".repeat(501) })));
    await assertFails(addDoc(col, msg("alice", { text: "" })));
  });

  it("messages are immutable", async () => {
    const ref = await addDoc(collection(as("alice"), "sessions", SID, "messages"), msg("alice"));
    await assertFails(updateDoc(doc(as("alice"), ref.path), { text: "edited" }));
    await assertFails(deleteDoc(doc(as("alice"), ref.path)));
  });
});

describe("meta (meeting point, regroup, ping)", () => {
  const meetingPoint = (uid) => ({
    active: true, lat: 34.024, lng: -6.8228, name: "Tour Hassan", setBy: "ALICE", setByUid: uid,
    updatedAt: serverTimestamp(),
  });

  it("members can set and clear the meeting point", async () => {
    const ref = doc(as("alice"), "sessions", SID, "meta", "meetingPoint");
    await assertSucceeds(setDoc(ref, meetingPoint("alice")));
    await assertSucceeds(getDoc(ref));

    await setDoc(doc(as("bob"), "sessions", SID, "members", "bob"), member("bob"));
    await assertSucceeds(setDoc(doc(as("bob"), "sessions", SID, "meta", "meetingPoint"), { active: false }, { merge: true }));
  });

  it("outsiders cannot move the meeting point or read it", async () => {
    await assertFails(setDoc(doc(as("mallory"), "sessions", SID, "meta", "meetingPoint"), meetingPoint("mallory")));
    await assertFails(getDoc(doc(as("mallory"), "sessions", SID, "meta", "meetingPoint")));
  });

  it("a member cannot set a meeting point in someone else's name", async () => {
    await assertFails(setDoc(doc(as("alice"), "sessions", SID, "meta", "meetingPoint"), meetingPoint("bob")));
  });

  it("regroup alerts must come from the caller", async () => {
    const ref = doc(as("alice"), "sessions", SID, "meta", "regroup");
    const alert = { id: Date.now(), active: true, triggeredByName: "ALICE", triggeredAt: serverTimestamp() };
    await assertSucceeds(setDoc(ref, { ...alert, triggeredBy: "alice" }));
    await assertFails(setDoc(ref, { ...alert, triggeredBy: "bob" }));
  });

  it("pings can only target members of the group", async () => {
    await setDoc(doc(as("bob"), "sessions", SID, "members", "bob"), member("bob"));
    const ref = doc(as("alice"), "sessions", SID, "meta", "ping");
    const ping = { pingId: Date.now(), from: "ALICE", ts: Date.now() };
    await assertSucceeds(setDoc(ref, { ...ping, to: "bob" }));
    await assertFails(setDoc(ref, { ...ping, to: "stranger" }));
  });

  it("unknown meta documents are rejected", async () => {
    await assertFails(setDoc(doc(as("alice"), "sessions", SID, "meta", "admin"), { anything: true }));
  });
});
