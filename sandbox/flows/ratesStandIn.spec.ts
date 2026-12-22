import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { weirdStatements } from "../weird.ts";

/**
 * IMP-01 with a Commerzbank file from before the seed, as the fake owner: the
 * leap-day statement from sandbox:weird. The seed has no rates that far back,
 * so the import asks for them, and the sandbox's app server asks its loopback
 * stand-in, never the real rates service. The stand-in's made-up rate is 1.08
 * USD per EUR every day, so €12.90 is $13.93, where any real ECB rate for the
 * day would give another amount.
 */

/** Only on request, for a PR's Proof: the finished import shows only after a click. */
async function picture(page: Page, name: string): Promise<void> {
  const folder = process.env.SANDBOX_SHOT_DIR;
  if (!folder) return;
  mkdirSync(folder, { recursive: true });
  // Next's dev badge floats over the page, and it isn't part of the app.
  await page.addStyleTag({ content: "nextjs-portal { display: none; }" });
  await page.screenshot({ path: join(folder, `${name}.png`), animations: "disabled" });
}

test("IMP-01 a Commerzbank file from before the seed gets the stand-in's rate", async ({ page }) => {
  const today = new Date().toLocaleDateString("en-CA");
  const german = weirdStatements(today, ["leap-day"]).find(({ name }) => name.startsWith("DE"));
  if (german === undefined) throw new Error("The leap-day fixture has no Commerzbank file.");
  const leapYear = /29\.02\.(\d{4})/.exec(german.text)?.[1];
  if (leapYear === undefined) throw new Error("The leap-day file has no 29 February row.");

  await page.goto("/import");
  await page.locator('input[type="file"]').setInputFiles({
    name: german.name,
    mimeType: "text/csv",
    buffer: Buffer.from(german.text),
  });
  await page.getByRole("button", { name: "Import", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Import Finished" })).toBeVisible();
  await picture(page, "imp-01-leap-day-finished");

  await page.goto(`/transactions?month=${leapYear}-02`);
  const row = page.locator("table tbody tr").filter({ hasText: "Muster Schalttag Markt" });
  await expect(row).toHaveCount(1);
  await expect(row).toContainText("-$13.93");
  await expect(row).toContainText("-€12.90");
  await picture(page, "imp-01-leap-day-transactions");
});
