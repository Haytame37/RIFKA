import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

// UI tests that need no backend: they run anywhere (`npm run test:e2e:ui`).

test.describe("landing page", () => {
  test("loads with SEO, manifest and no JS error", async ({ page }) => {
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto("/");
    await expect(page).toHaveTitle(/RIFQA/);
    await expect(page.locator('meta[name="description"]')).toHaveAttribute("content", /groupe/);
    await expect(page.locator('link[rel="manifest"]')).toHaveAttribute("href", "/manifest.webmanifest");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    expect(errors).toEqual([]);
  });

  test("has no horizontal scroll on a phone", async ({ page }) => {
    await page.goto("/");
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(1);
  });

  test("switches language and sets <html lang>", async ({ page }) => {
    await page.goto("/");
    const before = await page.getByRole("heading", { level: 1 }).innerText();
    await page.locator("select").first().selectOption("en");
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await expect(page.getByRole("heading", { level: 1 })).not.toHaveText(before);
  });

  test("footer links to the legal pages", async ({ page }) => {
    await page.goto("/");
    for (const [name, path] of [["Confidentialité", "/privacy.html"], ["Conditions d'utilisation", "/terms.html"], ["Supprimer mon compte", "/delete-account.html"]]) {
      await expect(page.getByRole("link", { name, exact: true })).toHaveAttribute("href", path);
    }
  });

  test("web app manifest is valid", async ({ request }) => {
    const res = await request.get("/manifest.webmanifest");
    expect(res.ok()).toBeTruthy();
    const manifest = await res.json();
    expect(manifest.name).toMatch(/RIFQA/);
    expect(manifest.icons.some((i) => i.sizes === "512x512")).toBeTruthy();
    for (const icon of manifest.icons) expect((await request.get(icon.src)).ok()).toBeTruthy();
  });
});

test.describe("offline and installable", () => {
  test("service worker and manifest are served as files, not as the SPA page", async ({ request }) => {
    const sw = await request.get("/sw.js");
    expect(sw.headers()["content-type"]).toMatch(/javascript/);
    expect(await sw.text()).toContain("rifqa-shell");
    const manifest = await request.get("/manifest.webmanifest");
    expect(await manifest.text()).toContain('"short_name"');
  });

  test("the app shell opens without network after a first visit", async ({ page, context }) => {
    await page.goto("/");
    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.reload(); // now controlled by the service worker
    await context.setOffline(true);
    await page.reload();
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await context.setOffline(false);
  });
});

test.describe("joining a group", () => {
  test("an invite link pre-fills the group", async ({ page }) => {
    await page.goto("/?s=k7m2q9xw4c");
    await page.getByRole("button", { name: "Connexion" }).first().click();
    await expect(page.getByText("Vous avez été invité")).toBeVisible();
    await expect(page.getByText("K7M2-Q9XW-4C")).toBeVisible();
  });

  test("a malformed invite link is ignored", async ({ page }) => {
    await page.goto("/?s=../../etc%2Fpasswd");
    await page.getByRole("button", { name: "Connexion" }).first().click();
    await expect(page.getByText("Vous avez été invité")).toHaveCount(0);
  });

  test("guest mode asks for a name", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Connexion" }).first().click();
    await page.getByRole("button", { name: /Continuer en mode invité/ }).click();
    await page.getByRole("button", { name: /Accéder à la carte/ }).click();
    await expect(page.getByText("Entrez votre prénom ou pseudo")).toBeVisible();
  });

  test("sign-in validates the email", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Connexion" }).first().click();
    await page.getByPlaceholder("votre.email@exemple.com").fill("pas-un-email");
    await page.getByRole("button", { name: /Connexion →/ }).click();
    await expect(page.getByText("Entrez votre email")).toBeVisible();
  });

  test("offline: shows an error and never joins a group silently", async ({ page }) => {
    // Every Firebase call fails as if the phone had no network
    await page.route(/127\.0\.0\.1:(9099|8080)|googleapis\.com/, (route) => route.abort("internetdisconnected"));
    await page.goto("/");
    await page.getByRole("button", { name: "Connexion" }).first().click();
    await page.getByRole("button", { name: /Continuer en mode invité/ }).click();
    await page.getByPlaceholder("Ex: Haytame").fill("Sara");
    await page.getByRole("button", { name: /Accéder à la carte/ }).click();
    await expect(page.getByText(/Pas de connexion internet/)).toBeVisible();
    expect(await page.evaluate(() => localStorage.getItem("rifqa-session-v2"))).toBeNull();
  });
});

test.describe("legal pages", () => {
  test("privacy policy covers location, retention and rights", async ({ page }) => {
    await page.goto("/privacy.html");
    await expect(page.getByRole("heading", { name: "Politique de confidentialité" })).toBeVisible();
    for (const text of ["arrière-plan", "24 h", "09-08", "Quitter"]) {
      await expect(page.locator("main")).toContainText(text);
    }
  });

  test("account deletion is reachable from the web", async ({ page }) => {
    await page.goto("/delete-account.html");
    await page.getByRole("link", { name: /Ouvrir le formulaire/ }).click();
    await expect(page.getByRole("dialog", { name: "Supprimer mon compte" })).toBeVisible();
    await page.getByRole("button", { name: /Supprimer définitivement/ }).click();
    await expect(page.getByRole("alert")).toContainText("email et le mot de passe");
  });

  test("the join screen links to privacy, terms and account deletion", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Connexion" }).first().click();
    const legal = page.getByRole("navigation", { name: "Informations légales" });
    await expect(legal.getByRole("link", { name: "Confidentialité" })).toBeVisible();
    await legal.getByRole("button", { name: "Supprimer mon compte" }).click();
    await expect(page.getByRole("dialog", { name: "Supprimer mon compte" })).toBeVisible();
  });
});

test.describe("accessibility (axe, WCAG 2.1 A/AA)", () => {
  test.use({ reducedMotion: "reduce" });

  // Let entrance animations finish: a half-faded element reports a false contrast failure
  const scan = async (page) => {
    await page.waitForTimeout(1200);
    return new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  };

  const blocking = (results) =>
    results.violations
      .filter((v) => v.impact === "critical" || v.impact === "serious")
      .map((v) => `${v.id} (${v.impact}): ${v.nodes.length} element(s) — ${v.help}`);

  test("landing page", async ({ page }) => {
    await page.goto("/");
    expect(blocking(await scan(page))).toEqual([]);
  });

  test("sign-in screen", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Connexion" }).first().click();
    await expect(page.getByPlaceholder("votre.email@exemple.com")).toBeVisible();
    expect(blocking(await scan(page))).toEqual([]);
  });

  test("guest screen", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Connexion" }).first().click();
    await page.getByRole("button", { name: /Continuer en mode invité/ }).click();
    expect(blocking(await scan(page))).toEqual([]);
  });

  test("privacy policy", async ({ page }) => {
    await page.goto("/privacy.html");
    expect(blocking(await scan(page))).toEqual([]);
  });

  for (const theme of ["dark", "light"]) {
    test(`landing and sign-in in ${theme} theme`, async ({ page }) => {
      await page.addInitScript((t) => localStorage.setItem("rifqa-theme", t), theme);
      await page.goto("/");
      expect(blocking(await scan(page))).toEqual([]);
      await page.getByRole("button", { name: "Connexion" }).first().click();
      expect(blocking(await scan(page))).toEqual([]);
    });
  }
});
