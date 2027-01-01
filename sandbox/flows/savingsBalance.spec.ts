import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { monthsAgo } from "./ownerRows.ts";
import { newestFromBank, shown, tileOf } from "./savings.ts";
import { expect, test, type Page } from "./test.ts";
import { expectNoSidewaysScroll, shotName, WIDTHS } from "./widths.ts";

/**
 * OVR-05: the savings balance the bank reports, and how far Money Saved says the
 * accounts' rows go, in each view and in earlier months. It only reads. Sandbox
 * Savings opens at $5,000.00 four months ago and gains $1,003.12 in each full
 * month, the last of it on the 27th. The month after its first has no rows.
 */

const NO_BALANCE = "Savings BalanceNo balance yetEnter a balance in Settings";
const SAVED_HINT = "Brokerage plus the change in savings accounts";

/** Only on request, for a PR's Proof. */
async function picture(page: Page, name: string): Promise<void> {
  const folder = process.env.SANDBOX_SHOT_DIR;
  if (!folder) return;
  mkdirSync(folder, { recursive: true });
  // Next's dev badge floats over the page, and it isn't part of the app.
  await page.addStyleTag({ content: "nextjs-portal { display: none; }" });
  await tileOf(page, "Savings Balance").scrollIntoViewIfNeeded();
  await page.screenshot({ path: join(folder, `${name}.png`), animations: "disabled" });
}

async function open(page: Page, month: string, view: string): Promise<void> {
  await page.goto(`/?month=${month}&view=${view}`, { waitUntil: "networkidle" });
  await expect(page.getByRole("region", { name: "Month summary" })).toBeVisible();
}

const lastRowOf = (month: string) => shown(`${month}-27`);

/** Four across on a desktop, and two by two on a phone. */
async function expectTilesInRows(page: Page, across: number): Promise<void> {
  const tops: number[] = [];
  for (const label of ["Income", "Net Saved", "Money Saved", "Savings Balance"]) {
    const box = await tileOf(page, label).boundingBox();
    tops.push(Math.round(box?.y ?? -1));
  }
  const rows = [...new Set(tops)];
  expect(rows).toHaveLength(tops.length / across);
  for (const row of rows) expect(tops.filter((top) => top === row)).toHaveLength(across);
}

for (const width of WIDTHS) {
  test(`OVR-05 the savings balance follows the month and the view, at ${width.name} width`, async ({
    page,
  }) => {
    await page.setViewportSize(width.viewport);
    const savings = tileOf(page, "Savings Balance");
    const saved = tileOf(page, "Money Saved");

    await open(page, monthsAgo(0), "us");
    const newest = newestFromBank();
    await expect(savings).toHaveText(`Savings Balance${newest.amount}As of ${newest.day}`);
    // No row is from the month's last day, so Money Saved says how far they go.
    await expect(saved).toContainText(
      `${SAVED_HINT}Sandbox Savings has no rows after ${newest.day}.`,
    );

    const last = monthsAgo(1);
    await open(page, last, "us");
    await expect(savings).toHaveText(`Savings Balance$8,009.36As of ${lastRowOf(last)}`);
    await expectTilesInRows(page, width.name === "phone" ? 2 : 4);
    await expectNoSidewaysScroll(page);
    await picture(page, shotName("ovr-05-us", width));

    await page.getByRole("link", { name: "Previous month" }).click();
    await expect(savings).toHaveText(`Savings Balance$7,006.24As of ${lastRowOf(monthsAgo(2))}`);
    await picture(page, shotName("ovr-05-us-earlier", width));

    // A month with no rows ends on the month before's balance, and says so.
    await page.getByRole("link", { name: "Previous month" }).click();
    await expect(savings).toHaveText(`Savings Balance$6,003.12As of ${lastRowOf(monthsAgo(4))}`);
    // The account has newer rows, so Money Saved has nothing to add, though the month has none.
    await expect(saved).toHaveText(`Money Saved$0.00${SAVED_HINT}`);

    await open(page, last, "combined");
    await expect(savings).toHaveText(
      `Savings Balance$8,009.36US only, as of ${lastRowOf(last)}. Germany has no balance yet.Enter a balance in Settings`,
    );
    await expect(saved).toContainText("Sandbox Commerzbank Savings has no rows yet.");
    await expectNoSidewaysScroll(page);
    await picture(page, shotName("ovr-05-combined", width));

    // Before the account's first row.
    await open(page, monthsAgo(20), "us");
    await expect(savings).toHaveText(NO_BALANCE);

    await open(page, last, "germany");
    await expect(savings).toHaveText(NO_BALANCE);
    await expectNoSidewaysScroll(page);
    await picture(page, shotName("ovr-05-germany", width));

    await savings.getByRole("link", { name: "Enter a balance in Settings" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Settings" })).toBeVisible();
  });
}
