import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { expect, test, type Page } from "./test.ts";
import { signInThroughPages } from "../signIn.ts";
import { SECOND_USER } from "../users.ts";
import { DESKTOP, expectNoSidewaysScroll, PHONE } from "./widths.ts";

/** AUTH-10: a save from a page that's still open after a log out in another tab. */

const LOGGED_OUT = "This change wasn't saved, because you're logged out. Log in, then try again here.";
const LOGGED_OUT_BACKUP =
  "No file was made, because you're logged out. Log in, then try the backup again.";
const TYPED = "Logged out category";
/** An authenticator code lasts this long, and works once. */
const CODE_MS = 30_000;

// Starts signed out, and logs out for real, so it never uses the owner's saved session.
test.use({ storageState: { cookies: [], origins: [] } });

/** Only on request, for a PR's Proof. */
async function picture(page: Page, name: string): Promise<void> {
  const folder = process.env.SANDBOX_SHOT_DIR;
  if (!folder) return;
  mkdirSync(folder, { recursive: true });
  await page.addStyleTag({ content: "nextjs-portal { display: none; }" });
  await page.screenshot({ path: join(folder, `${name}.png`), animations: "disabled" });
}

test("AUTH-10 a save after logging out in another tab says so, and works after logging in again", async ({
  page,
  context,
}) => {
  test.setTimeout(150_000);
  await signInThroughPages(page, SECOND_USER);
  await page.goto("/settings", { waitUntil: "networkidle" });
  const name = page.getByRole("textbox", { name: "New Category" });
  await name.fill(TYPED);

  const other = await context.newPage();
  await other.goto("/settings", { waitUntil: "networkidle" });
  await other.getByRole("button", { name: "Log Out" }).filter({ visible: true }).click();
  await other.waitForURL("**/login");
  await other.close();

  const save = page.getByRole("button", { name: "Add Category" });
  const message = page.getByText(LOGGED_OUT).filter({ visible: true });
  await save.click();
  await expect(message).toHaveCount(1);
  await expect(name).toHaveValue(TYPED);
  await expect(page).toHaveURL(/\/settings$/);
  await picture(page, "auth-10-logged-out");

  // On a phone the form is another one, with a message of its own.
  await page.setViewportSize(PHONE);
  await expect(message).toHaveCount(0);
  await name.fill(TYPED);
  await save.click();
  await expect(message).toHaveCount(1);
  await expect(page.getByRole("link", { name: "Log In" })).toBeVisible();
  await expect(name).toHaveValue(TYPED);
  await expectNoSidewaysScroll(page);
  await picture(page, "auth-10-logged-out-phone");
  await page.setViewportSize(DESKTOP);

  // Back Up reads in the browser, so it finds out by itself.
  await page.getByRole("button", { name: "Back Up" }).click();
  await expect(page.getByText(LOGGED_OUT_BACKUP)).toBeVisible();

  // Log In opens beside this page, so what was typed is still here afterwards.
  const opened = context.waitForEvent("page");
  await page.getByRole("link", { name: "Log In" }).first().click();
  const logIn = await opened;
  await logIn.waitForURL("**/login");
  await logIn.waitForTimeout(CODE_MS - (Date.now() % CODE_MS) + 1_000);
  await signInThroughPages(logIn, SECOND_USER);
  await logIn.close();

  await expect(name).toHaveValue(TYPED);
  await save.click();
  await expect(page.getByRole("button", { name: `Move ${TYPED} up` })).toBeVisible();
  await expect(message).toHaveCount(0);
});
