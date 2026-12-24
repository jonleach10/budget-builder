import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { expect, test, type Page } from "./test.ts";
import { openLogIn } from "../signIn.ts";
import { totpCode } from "../totp.ts";
import { SETUP_USER } from "../users.ts";
import { PHONE } from "./widths.ts";

// Starts signed out, not with the owner's saved session.
test.use({ storageState: { cookies: [], origins: [] } });

async function logInWithPassword(page: Page): Promise<void> {
  await openLogIn(page);
  await page.getByLabel("Email").fill(SETUP_USER.email);
  await page.getByLabel("Password").fill(SETUP_USER.password);
  await page.getByRole("button", { name: "Log In" }).click();
}

// Runs before AUTH-05 below, which gives the user an authenticator for good.
test("the setup user logs in with a password and is sent to Set Up Authenticator", async ({
  page,
}) => {
  await logInWithPassword(page);

  await page.waitForURL("**/login/mfa/setup");
  await expect(page.getByRole("heading", { name: "Set Up Authenticator" })).toBeVisible();
  await expect(page).toHaveTitle("Set Up Authenticator · Budget Builder");
});

// Once per seed, so the setup runs at desktop width and the second log in on a phone.
test("AUTH-05 the setup user sets up an authenticator, and the next log in asks for its code", async ({
  page,
}) => {
  await logInWithPassword(page);
  await page.waitForURL("**/login/mfa/setup", { waitUntil: "networkidle" });

  // A blocked image is still "visible", with nothing drawn in it.
  const qrCode = page.getByRole("img", { name: "QR code for your authenticator app" });
  await expect
    .poll(() => qrCode.evaluate((image) => (image as HTMLImageElement).naturalWidth))
    .toBeGreaterThan(0);
  const folder = process.env.SANDBOX_SHOT_DIR;
  if (folder) {
    mkdirSync(folder, { recursive: true });
    await qrCode.screenshot({ path: join(folder, "auth-05-qr-code.png") });
  }

  const key = (await page.locator("code").innerText()).trim();
  await page.getByLabel("Code").fill(totpCode(key, Date.now() / 1000));
  await page.getByRole("button", { name: "Verify Code" }).click();
  // The whole path, because the page being left ends in /setup as well.
  await page.waitForURL(({ pathname }) => pathname === "/setup", { waitUntil: "networkidle" });
  await expect(page.getByRole("heading", { name: "Choose Your Countries" })).toBeVisible();

  await page.setViewportSize(PHONE);
  await page.getByRole("button", { name: "Log Out" }).click();
  await page.waitForURL("**/login");
  await logInWithPassword(page);
  await page.waitForURL("**/login/mfa");
  await expect(page.getByRole("heading", { name: "Enter Code" })).toBeVisible();
});
