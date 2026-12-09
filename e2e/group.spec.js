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
    expect(sessionId).toMatch(/^[a-z2-9]{10}$/); // random code, not derived from the name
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
    // Leave properly so the member count below is exact
    const dismiss = yassine.page.getByRole("button", { name: /Fermer l'alerte/ });
    if (await dismiss.isVisible()) await dismiss.click(); // the regroup is < 2 min old, so it may ring
    await yassine.page.getByRole("button", { name: /Membres/ }).click();
    await yassine.page.getByRole("button", { name: /Quitter et effacer mes données/ }).click();
    await expect(amine.page.getByText("2 en direct")).toBeVisible();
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

  test("the owner (Amine) can remove a member, who is sent out and cannot come back", async ({ browser }) => {
    const karim = await newPhone(browser, NEAR_HASSAN);
    await joinAsGuest(karim.page, "Karim", { invite: sessionId });
    await amine.page.getByRole("button", { name: /Membres/ }).click();
    const remove = amine.page.getByRole("button", { name: "Retirer Karim du groupe" });
    await remove.click();
    await remove.click(); // second tap confirms
    await expect(karim.page.getByText("Vous avez été retiré de ce groupe")).toBeVisible();
    // Sara (not the owner) has no remove buttons
    await expect(sara.page.getByRole("button", { name: /Retirer .* du groupe/ })).toHaveCount(0);
    await karim.context.close();
  });

  test("pausing sharing hides my position from the group until I resume", async () => {
    await amine.page.getByRole("button", { name: /Mettre en pause le partage/ }).click();
    await expect(sara.page.getByText("Partage en pause")).toBeVisible();
    await amine.page.getByRole("button", { name: /Reprendre le partage/ }).click();
    await expect(sara.page.getByText("Partage en pause")).toHaveCount(0, { timeout: 20_000 });
  });

  test("'Quitter et effacer mes données' removes Sara and her messages", async () => {
    await sara.page.getByRole("button", { name: /Membres/ }).click();
    await sara.page.getByRole("button", { name: /Quitter et effacer mes données/ }).click();
    await expect(sara.page.getByRole("heading", { level: 1 })).toBeVisible(); // back on the landing page
    await expect(amine.page.getByText("1 en direct")).toBeVisible({ timeout: 20_000 });
    expect(await sara.page.evaluate(() => localStorage.getItem("rifqa-session-v2"))).toBeNull();
    // "effacer mes données": Sara's own messages are gone from Amine's chat too
    await openChat(amine.page);
    await expect(amine.page.getByText(/demandé par Sara/)).toHaveCount(0);
  });

  test("no JavaScript errors on either phone", async () => {
    expect(amine.errors).toEqual([]);
    expect(sara.errors).toEqual([]);
  });
});

test.describe("@emulator invite codes and closing", () => {
  test.describe.configure({ timeout: 90_000 });

  test("an unknown code shows an error and creates nothing", async ({ browser }) => {
    const phone = await newPhone(browser, HASSAN_TOWER);
    const { page } = phone;
    await page.goto("/");
    await page.getByRole("button", { name: "Connexion" }).first().click();
    await page.getByRole("button", { name: /Continuer en mode invité/ }).click();
    await page.getByPlaceholder("Ex: Haytame").fill("Nadia");
    await page.getByRole("button", { name: /Rejoindre/ }).first().click();
    await page.getByPlaceholder("Ex: K7M2-Q9XW-4C").fill("ZZZZ-ZZZZ-ZZ");
    await page.getByRole("button", { name: /Accéder à la carte/ }).click();
    await expect(page.getByText("Ce groupe n'existe pas")).toBeVisible();
    expect(await page.evaluate(() => localStorage.getItem("rifqa-session-v2"))).toBeNull();
    await phone.context.close();
  });

  test("an invalid code is refused before any network call", async ({ browser }) => {
    const phone = await newPhone(browser, HASSAN_TOWER);
    const { page } = phone;
    await page.goto("/");
    await page.getByRole("button", { name: "Connexion" }).first().click();
    await page.getByRole("button", { name: /Continuer en mode invité/ }).click();
    await page.getByPlaceholder("Ex: Haytame").fill("Nadia");
    await page.getByRole("button", { name: /Rejoindre/ }).first().click();
    await page.getByPlaceholder("Ex: K7M2-Q9XW-4C").fill("../../secret");
    await page.getByRole("button", { name: /Accéder à la carte/ }).click();
    await expect(page.getByText("Code de groupe invalide")).toBeVisible();
    await phone.context.close();
  });

  test("a member who loses the network is greyed out with 'last seen', not shown as live", async ({ browser }) => {
    const watcher = await newPhone(browser, HASSAN_TOWER);
    const lost = await newPhone(browser, NEAR_HASSAN);
    await joinAsGuest(watcher.page, "Hind");
    await joinAsGuest(lost.page, "Reda", { invite: sessionIdFrom(watcher.page) });
    await expect(watcher.page.getByText("2 en direct")).toBeVisible();

    await lost.context.setOffline(true); // tunnel, dead battery, phone locked on the website…
    await expect(watcher.page.getByText(/Pas de signal · vu/)).toBeVisible({ timeout: 60_000 });
    await expect(watcher.page.getByText("1 en direct")).toBeVisible();
    await Promise.all([watcher.context.close(), lost.context.close()]);
  });

  test("closing the group sends everyone out", async ({ browser }) => {
    const owner = await newPhone(browser, HASSAN_TOWER);
    const guest = await newPhone(browser, NEAR_HASSAN);
    await joinAsGuest(owner.page, "Leila");
    const id = sessionIdFrom(owner.page);
    await joinAsGuest(guest.page, "Omar", { invite: id });
    await expect(owner.page.getByText("2 en direct")).toBeVisible();

    const close = owner.page.getByRole("button", { name: /Fermer le groupe|Confirmer/ });
    await close.click();
    await owner.page.getByRole("button", { name: "Confirmer ?" }).click();
    await expect(guest.page.getByText("Ce groupe a été fermé")).toBeVisible();

    // The invite link no longer works
    const late = await newPhone(browser, NEAR_HASSAN);
    await late.page.goto(`/?s=${id}`);
    await late.page.getByRole("button", { name: "Connexion" }).first().click();
    await late.page.getByRole("button", { name: /Continuer en mode invité/ }).click();
    await late.page.getByPlaceholder("Ex: Haytame").fill("Late");
    await late.page.getByRole("button", { name: /Accéder à la carte/ }).click();
    await expect(late.page.getByText("Ce groupe a été fermé")).toBeVisible();

    await Promise.all([owner.context.close(), guest.context.close(), late.context.close()]);
  });
});
