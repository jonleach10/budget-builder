import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { expect, test, type Page } from "./test.ts";
import { openLogIn } from "../signIn.ts";
import { secondsLeft, totpCode } from "../totp.ts";
import { readTotpSecret, SECOND_USER } from "../users.ts";
import { shotName, WIDTHS } from "./widths.ts";

/**
 * AUTH-11, AUTH-12 and BUD-10: text typed while a page's code is still on its way.
 * Other flows wait for the page to go quiet before they type, which hides this.
 */

/** Only on request, for a PR's Proof. */
async function picture(page: Page, name: string): Promise<void> {
  const folder = process.env.SANDBOX_SHOT_DIR;
  if (!folder) return;
  mkdirSync(folder, { recursive: true });
  // Next's dev badge floats over the page, and it isn't part of the app.
  await page.addStyleTag({ content: "nextjs-portal { display: none; }" });
  await page.screenshot({ path: join(folder, `${name}.png`), animations: "disabled" });
}

/** Opens the page with its scripts held back, as on a slow phone. */
async function openWithoutItsCode(page: Page, address: string): Promise<() => Promise<void>> {
  let release = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  const scripts = "**/_next/static/**/*.js*";
  await page.route(scripts, async (route) => {
    await held;
    await route.continue();
  });
  // The page never finishes loading while they're held.
  await page.goto(address, { waitUntil: "commit" });
  return async () => {
    release();
    await page.waitForLoadState("networkidle");
    await page.unroute(scripts);
  };
}

for (const width of WIDTHS) {
  test.describe(`on a ${width.name}`, () => {
    test.use({ viewport: width.viewport });

    test("BUD-10 an amount typed before the page's code loads stays, and is saved", async ({ page }) => {
      // The table and the phone's list each have a field, and one of them shows.
      const amount = page
        .getByRole("textbox", { name: "Budget for Groceries" })
        .filter({ visible: true });
      const loadTheCode = await openWithoutItsCode(page, "/budget?view=us");
      const before = await amount.inputValue();
      const typed = before === "321.00" ? "322.00" : "321.00";
      await amount.fill(typed);

      await loadTheCode();
      await expect(amount).toHaveValue(typed);
      const save = page.waitForRequest((request) => request.method() === "POST");
      await page.getByRole("button", { name: "Save Budget" }).filter({ visible: true }).click();
      // The other amounts stay out of the save, which could undo another device's change.
      const sent = JSON.parse((await save).postData() ?? "[]") as object[];
      const [amounts, typedEarlier] = sent.slice(2);
      expect(Object.values(amounts)).toEqual([typed]);
      expect(typedEarlier).toEqual({});
      await expect(page.getByText("Budget saved.")).toBeVisible();
      await picture(page, shotName("bud-10-saved", width));
      await page.reload({ waitUntil: "networkidle" });
      await expect(amount).toHaveValue(typed);

      // Another month starts from what's stored, not from the fields of this one.
      await amount.fill("999.00");
      await page.getByRole("link", { name: "Previous month" }).click();
      await page.waitForURL(/month=/);
      await page.waitForLoadState("networkidle");
      await expect(amount).not.toHaveValue("999.00");

      // Puts back what was there, for the flows after this one.
      await page.goto("/budget?view=us", { waitUntil: "networkidle" });
      await amount.fill(before);
      await page.getByRole("button", { name: "Save Budget" }).filter({ visible: true }).click();
      await expect(page.getByText("Budget saved.")).toBeVisible();
    });

    test.describe("logged out", () => {
      test.use({ storageState: { cookies: [], origins: [] } });

      test("AUTH-11 an email and password typed before Log In's code loads stay, and work", async ({
        page,
      }) => {
        // React can name a field's text when it isn't what the server drew.
        const logged: string[] = [];
        page.on("console", (message) => logged.push(message.text()));
        page.on("pageerror", (error) => logged.push(error.message));
        const loadTheCode = await openWithoutItsCode(page, "/login");
        await page.getByLabel("Email").fill(SECOND_USER.email);
        await page.getByLabel("Password").fill(SECOND_USER.password);

        await loadTheCode();
        await expect(page.getByLabel("Email")).toHaveValue(SECOND_USER.email);
        await expect(page.getByLabel("Password")).toHaveValue(SECOND_USER.password);
        await picture(page, shotName("auth-11-kept", width));
        await page.getByRole("button", { name: "Log In" }).click();
        await page.waitForURL("**/login/mfa");
        await expect(page.getByRole("heading", { name: "Enter Code" })).toBeVisible();
        expect(logged.join("\n")).not.toContain(SECOND_USER.email);
        expect(logged.join("\n")).not.toContain(SECOND_USER.password);
      });

      // Without its code, a form is sent as an address. A name would put the text in it.
      test("AUTH-11 sending Log In before its code loads puts nothing in the address", async ({ page }) => {
        await openWithoutItsCode(page, "/login");
        await page.getByLabel("Email").fill(SECOND_USER.email);
        await page.getByLabel("Password").fill(SECOND_USER.password);
        await page.getByLabel("Password").press("Enter");
        await page.waitForTimeout(1_000);

        expect(new URL(page.url()).pathname).toBe("/login");
        expect(new URL(page.url()).search.replace("?", "")).toBe("");
      });

      test("AUTH-12 a sign-in code typed before Enter Code's code loads stays, and works", async ({
        page,
      }) => {
        test.setTimeout(90_000);
        const logged: string[] = [];
        page.on("console", (message) => logged.push(message.text()));
        page.on("pageerror", (error) => logged.push(error.message));
        await openLogIn(page);
        await page.getByLabel("Email").fill(SECOND_USER.email);
        await page.getByLabel("Password").fill(SECOND_USER.password);
        await page.getByRole("button", { name: "Log In" }).click();
        await page.waitForURL("**/login/mfa");

        const loadTheCode = await openWithoutItsCode(page, "/login/mfa");
        const field = page.getByLabel("Code");
        // Without its code, the form is sent as an address, as on Log In.
        await field.fill("123456");
        await field.press("Enter");
        await page.waitForTimeout(1_000);
        expect(new URL(page.url()).pathname).toBe("/login/mfa");
        expect(new URL(page.url()).search.replace("?", "")).toBe("");

        // A code works once, and another flow can have used this one.
        await page.waitForTimeout(secondsLeft(Date.now() / 1000) * 1_000 + 500);
        const code = totpCode(readTotpSecret(SECOND_USER), Date.now() / 1000);
        await field.fill(code);
        await loadTheCode();
        await expect(field).toHaveValue(code);
        await picture(page, shotName("auth-12-kept", width));
        await page.getByRole("button", { name: "Verify Code" }).click();
        await page.waitForURL(({ pathname }) => pathname === "/", { timeout: 15_000 });
        expect(logged.join("\n")).not.toContain(code);
      });
    });
  });
}
