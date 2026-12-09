import { expect, devices } from "@playwright/test";

// Places in Rabat used as fake GPS positions
export const HASSAN_TOWER = { latitude: 34.0240, longitude: -6.8228 };
export const NEAR_HASSAN = { latitude: 34.0242, longitude: -6.8226 }; // ~30 m away
export const OUDAYAS = { latitude: 34.0313, longitude: -6.8361 };     // ~1.5 km away

/** Opens a fresh browser "phone" with GPS at `position`. */
export async function newPhone(browser, position) {
  const context = await browser.newContext({
    ...devices["Pixel 7"],
    geolocation: position,
    permissions: ["geolocation"],
    locale: "fr-FR",
  });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  return { context, page, errors };
}

/** From the landing page (or an invite link), joins as a guest. */
export async function joinAsGuest(page, name, { invite } = {}) {
  await page.goto(invite ? `/?s=${invite}` : "/");
  await page.getByRole("button", { name: "Connexion" }).first().click();
  await page.getByRole("button", { name: /Continuer en mode invité/ }).click();
  await page.getByPlaceholder("Ex: Haytame").fill(name);
  await page.getByRole("button", { name: /Accéder à la carte/ }).click();
  // Consent screen before any location is shared
  await page.getByRole("button", { name: "J'accepte et je partage ma position" }).click();
  await expect(page.getByText(/\d+ en direct/)).toBeVisible({ timeout: 20_000 });
}

export function sessionIdFrom(page) {
  return new URL(page.url()).searchParams.get("s");
}

export async function openChat(page) {
  await page.getByRole("button", { name: /Chat/ }).click();
}
