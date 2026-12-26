import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { openLogIn } from "../signIn.ts";
import { SECOND_USER } from "../users.ts";
import { expect, test, type Page } from "./test.ts";
import { expectNoSidewaysScroll, shotName, WIDTHS } from "./widths.ts";

/** PUB-01, PUB-02 and PUB-04. The intro during an outage is in authOutage.spec.ts. */

const LOCAL_HOST = "127.0.0.1:3100";
const HEADING = "One budget across two banks and two currencies";
const CODE_URL = "https://github.com/jonleach10/budget-builder";

async function expectIntro(page: Page): Promise<void> {
  await expect(page.getByRole("heading", { level: 1, name: HEADING })).toBeVisible();
  await expect(page).toHaveURL(`http://${LOCAL_HOST}/`);
  await expect(page).toHaveTitle("Budget Builder");
  // Nothing of the app: no figure, no sidebar and no way into a screen.
  await expect(page.getByText(/[$€][\d,]+\.\d\d/)).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Toggle Sidebar" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Budget", exact: true })).toHaveCount(0);
}

const robotsOf = (page: Page) => page.locator('meta[name="robots"]').getAttribute("content");

/** Only on request, for a PR's Proof. */
async function picture(page: Page, name: string): Promise<void> {
  const folder = process.env.SANDBOX_SHOT_DIR;
  if (!folder) return;
  mkdirSync(folder, { recursive: true });
  // Next's dev badge floats over the page, and it isn't part of the app.
  await page.addStyleTag({ content: "nextjs-portal { display: none; }" });
  await page.screenshot({ path: join(folder, `${name}.png`), animations: "disabled", fullPage: true });
}

test.describe("logged out", () => {
  // Starts signed out, not with the owner's saved session.
  test.use({ storageState: { cookies: [], origins: [] } });

  for (const width of WIDTHS) {
    test(`PUB-01 a visitor sees the intro, and Owner Log In opens Log In, on a ${width.name}`, async ({
      page,
    }) => {
      const problems: string[] = [];
      const hosts = new Set<string>();
      page.on("pageerror", (error) => problems.push(error.message));
      page.on("console", (message) => {
        if (message.type() === "error") problems.push(message.text());
      });
      page.on("request", (request) => hosts.add(new URL(request.url()).host));
      await page.setViewportSize(width.viewport);

      const response = await page.goto("/", { waitUntil: "networkidle" });
      expect(response?.status()).toBe(200);
      await expectIntro(page);
      await expect(page.getByRole("heading", { level: 3 })).toHaveCount(3);
      await expect(page.getByText("There's no signup.")).toBeVisible();
      for (const link of await page.getByRole("link", { name: /Code/ }).filter({ visible: true }).all()) {
        await expect(link).toHaveAttribute("href", CODE_URL);
      }
      // The demo isn't built, so nothing here may offer it.
      await expect(page.getByText(/demo/i)).toHaveCount(0);
      await expectNoSidewaysScroll(page);
      expect(await robotsOf(page)).toBe("index, follow");
      await picture(page, shotName("intro", width));

      await page.getByRole("link", { name: "Owner Log In" }).click();
      await expect(page.getByRole("heading", { level: 1, name: "Log In to Budget Builder" })).toBeVisible();
      await expect(page).toHaveURL(/\/login$/);
      await page.reload();
      expect(await robotsOf(page)).toBe("noindex, nofollow");

      expect(problems).toEqual([]);
      expect([...hosts]).toEqual([LOCAL_HOST]);
    });
  }

  // Stops at Enter Code, so it uses up no code another flow needs.
  test("PUB-01 someone who hasn't entered the code sees the intro, and no screen", async ({ page }) => {
    await openLogIn(page);
    await page.getByLabel("Email").fill(SECOND_USER.email);
    await page.getByLabel("Password").fill(SECOND_USER.password);
    await page.getByRole("button", { name: "Log In" }).click();
    await page.waitForURL("**/login/mfa", { waitUntil: "networkidle" });

    await page.goto("/");
    await expectIntro(page);

    await page.goto("/overview");
    await expect(page).toHaveURL(/\/login\/mfa$/);
  });

  test("PUB-04 anyone can load the app's name and icons, and nothing else", async ({ page }) => {
    await page.goto("/");
    const address = await page.locator('link[rel="manifest"]').getAttribute("href");
    expect(address).toBe("/manifest.webmanifest");

    const get = (path: string) => page.request.get(`http://${LOCAL_HOST}${path}`, { maxRedirects: 0 });
    const answer = await get(address ?? "");
    expect(answer.status()).toBe(200);
    const manifest = await answer.json();
    expect(manifest).toEqual({
      name: "Budget Builder",
      short_name: "Budget Builder",
      id: "/overview",
      start_url: "/overview",
      scope: "/",
      display: "standalone",
      background_color: "#05060f",
      theme_color: "#05060f",
      icons: [
        { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
        { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
        { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
      ],
    });

    const linked = await page
      .locator('link[rel="icon"], link[rel="apple-touch-icon"]')
      .evaluateAll((links) => links.map((link) => link.getAttribute("href") ?? ""));
    expect(linked.length).toBeGreaterThanOrEqual(3);
    const inManifest = manifest.icons.map((icon: { src: string }) => icon.src);
    for (const icon of [...linked, ...inManifest]) {
      const file = await get(icon);
      expect(file.status(), icon).toBe(200);
      expect(file.headers()["content-type"], icon).toMatch(/^image\//);
    }

    // An address that only looks like the file's stays behind the login.
    for (const path of ["/manifest.webmanifest/x", "/manifest", "/overview", "/demo"]) {
      const refused = await get(path);
      expect(refused.status(), path).toBe(307);
      expect(refused.headers().location, path).toMatch(/\/login$/);
    }

    // Next takes the ending off before the proxy sees it, so the page's own check has to stop these.
    for (const path of ["/.rsc", "/manifest.webmanifest.rsc"]) {
      const answer = await get(path);
      const text = await answer.text();
      if (answer.status() === 307) expect(answer.headers().location, path).toMatch(/\/login$/);
      else expect(text, path).toContain("NEXT_REDIRECT;replace;/login");
      expect(text, path).not.toMatch(/[$€][\d,]+\.\d\d/);
    }
  });
});

test("PUB-02 the owner, logged in, goes straight from / to the Overview", async ({ page }) => {
  await page.goto("/");

  await expect(page).toHaveURL(`http://${LOCAL_HOST}/overview`);
  await expect(page.getByRole("heading", { level: 1, name: "Overview" })).toBeVisible();
  expect(await robotsOf(page)).toBe("noindex, nofollow");

  // A bookmark from when the Overview was here.
  await page.goto("/?month=2026-10&view=combined");
  await expect(page).toHaveURL(`http://${LOCAL_HOST}/overview?month=2026-10&view=combined`);
});
