import type { Page } from "@playwright/test";
import { totpCode } from "./totp.ts";
import { readTotpSecret, type SandboxUser } from "./users.ts";

/** Waits for the page to go quiet, because a Log In click before React attaches only reloads the page. */
export async function openLogIn(page: Page): Promise<void> {
  await page.goto("/login", { waitUntil: "networkidle" });
}

/**
 * Through the real pages, with a real TOTP code, so nothing bypasses sign-in.
 * It ends at the Overview, or at the setup step for a user who hasn't chosen
 * their countries yet.
 */
export async function signInThroughPages(page: Page, user: SandboxUser): Promise<void> {
  await openLogIn(page);
  await page.getByLabel("Email").fill(user.email);
  await page.getByLabel("Password").fill(user.password);
  await page.getByRole("button", { name: "Log In" }).click();

  await page.waitForURL("**/login/mfa", { waitUntil: "networkidle" });
  await page.getByLabel("Code").fill(totpCode(readTotpSecret(user), Date.now() / 1000));
  await page.getByRole("button", { name: "Verify Code" }).click();

  await page.waitForURL(({ pathname }) => pathname === "/overview" || pathname === "/setup");
}
