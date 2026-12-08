import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { HASSAN_TOWER, OUDAYAS, NEAR_HASSAN, newPhone, joinAsGuest, sessionIdFrom, openChat } from "./helpers.js";

// Real-time scenarios with two (or three) phones. They need the Firebase emulators:
// `npm run test:e2e` starts them; CI runs this on every push.

test.describe("@emulator a group of friends", () => {
  test.describe.configure({ mode: "serial", timeout: 120_000 });

  /** @type {Awaited<ReturnType<typeof newPhone>>} */ let amine;
  /** @type {Awaited<ReturnType<typeof newPhone>>} */ let sara;
  let sessionId;

  test.beforeAll(async ({ browser }) => {
    amine = await newPhone(browser, HASSAN_TOWER);
    sara = await newPhone(browser, OUDAYAS); // ~1.5 km away
  });

  test.afterAll(async () => {
    await amine?.context.close();
    await sara?.context.close();
  });

  test("Amine creates a group", async () => {
    await joinAsGuest(amine.page, "Amine");
    sessionId = sessionIdFrom(amine.page);
    expect(sessionId).toMatch(/^amine-[a-z2-9]{10}$/);
    await expect(amine.page.getByText("1 en direct")).toBeVisible();
  });

  test("Sara joins from the invite link and both see each other", async () => {
    await joinAsGuest(sara.page, "Sara", { invite: sessionId });
    expect(sessionIdFrom(sara.page)).toBe(sessionId);
    await expect(amine.page.getByText("2 en direct")).toBeVisible();
    await expect(sara.page.getByText("2 en direct")).toBeVisible();
    await expect(sara.page.getByText("Amine", { exact: true }).first()).toBeVisible();
  });

  test("Amine is warned that Sara is far from the group", async () => {
    await expect(amine.page.getByText(/Sara.*éloigné/)).toBeVisible();
  });

  test("chat messages reach the other phone", async () => {
    await openChat(amine.page);
    const input = amine.page.getByRole("textbox", { name: "Message au groupe" });
    await input.fill("On se retrouve à la Tour Hassan");
    await amine.page.getByRole("button", { name: "Envoyer" }).click();

    await openChat(sara.page);
    await expect(sara.page.getByText("On se retrouve à la Tour Hassan")).toBeVisible();
  });

  test("a ping rings only the targeted member", async () => {
    await amine.page.getByRole("button", { name: /Membres/ }).click();
    await amine.page.getByRole("button", { name: /Ping/ }).click();
    await expect(sara.page.getByText("Amine vous cherche")).toBeVisible();
    await expect(amine.page.getByText("Amine vous cherche")).toHaveCount(0);
  });

  test("REGROUP alerts the group and sets a meeting point on the sender", async () => {
    await sara.page.getByRole("button", { name: /Membres/ }).click();
    await sara.page.getByRole("button", { name: "REGROUP" }).click();
    await expect(sara.page.getByText(/Demande de regroupement envoyée/)).toBeVisible();

    await expect(amine.page.getByText(/Regroupement urgent/i)).toBeVisible();
    await amine.page.getByRole("button", { name: /Définir le RDV sur Sara/ }).click();

    await expect(sara.page.getByText(/RDV Regroupement \(Sara\)/).first()).toBeVisible();
    await expect(amine.page.getByText(/RDV Regroupement \(Sara\)/).first()).toBeVisible();
  });

  test("the system message about the regroup appears in the chat", async () => {
    await openChat(amine.page);
    await expect(amine.page.getByText(/REGROUPEMENT URGENT demandé par Sara/)).toBeVisible();
  });

  test("a late joiner sees the whole group and the meeting point", async ({ browser }) => {
    // The regroup above is less than 2 minutes old, so this checks the meeting point
    // sync; the "stale alert" rule itself is unit-tested in tests/presence.test.js.
    const yassine = await newPhone(browser, NEAR_HASSAN);
    await joinAsGuest(yassine.page, "Yassine", { invite: sessionId });
    await expect(yassine.page.getByText("3 en direct")).toBeVisible();
    await expect(yassine.page.getByText(/RDV Regroupement \(Sara\)/).first()).toBeVisible();
    await yassine.context.close();
  });

  test("the map screen passes the accessibility scan", async () => {
    await amine.page.getByRole("button", { name: /Membres/ }).click();
    const results = await new AxeBuilder({ page: amine.page })
      .withTags(["wcag2a", "wcag2aa"])
      .exclude(".leaflet-container") // third-party map tiles and markers
      .analyze();
    const blocking = results.violations
      .filter((v) => v.impact === "critical" || v.impact === "serious")
      .map((v) => `${v.id}: ${v.help}`);
    expect(blocking).toEqual([]);
  });

  test("Quitter removes Sara from everyone's map", async () => {
    await sara.page.getByRole("button", { name: /Membres/ }).click();
    await sara.page.getByRole("button", { name: "Quitter" }).click();
    await expect(sara.page.getByRole("heading", { level: 1 })).toBeVisible(); // back on the landing page
    await expect(amine.page.getByText("1 en direct")).toBeVisible({ timeout: 20_000 });
    expect(await sara.page.evaluate(() => localStorage.getItem("rifqa-session-v2"))).toBeNull();
  });

  test("no JavaScript errors on either phone", async () => {
    expect(amine.errors).toEqual([]);
    expect(sara.errors).toEqual([]);
  });
});
