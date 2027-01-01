import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { expect, test, type Locator, type Page } from "./test.ts";
import { chaseBankFile, chaseCardFile, type BankRow } from "../../features/demo/statements.ts";
import type { SandboxFile } from "../generate.ts";
import { DESKTOP, expectNoSidewaysScroll, PHONE } from "./widths.ts";

/**
 * IMP-07: import doesn't pair a new row with a hidden one. The rows are in a
 * month before the seed's, so no other flow's month has them.
 */

function monthKey(offset: number): string {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + offset, 1))
    .toISOString()
    .slice(0, 7);
}

const MONTH = monthKey(-7);
const TRANSFER_NUMBER = "98765432101";

const checkingRow = (day: string, description: string, minor: number, type: string): BankRow => ({
  date: `${MONTH}-${day}`,
  description,
  minor,
  type,
});

/** One side of a numbered transfer, and one card payment entered twice. */
const CHECKING: SandboxFile = {
  name: "Chase1111_Activity_hidden.csv",
  text: chaseBankFile([
    checkingRow(
      "05",
      `Online Transfer to  SAV ...4444 transaction#: ${TRANSFER_NUMBER}`,
      -43_217,
      "ACCT_XFER",
    ),
    checkingRow("12", "SAMPLE HIDDEN BILL", -86_431, "MISC_DEBIT"),
    checkingRow("12", "SAMPLE HIDDEN COPY", -86_431, "MISC_DEBIT"),
  ]),
};

/** Each one's other side, in later statements. */
const OTHER_SIDES: readonly SandboxFile[] = [
  {
    name: "Chase4444_Activity_hidden.csv",
    text: chaseBankFile([
      checkingRow(
        "05",
        `Online Transfer from  CHK ...1111 transaction#: ${TRANSFER_NUMBER}`,
        43_217,
        "ACCT_XFER",
      ),
    ]),
  },
  {
    name: "Chase2222_Activity_hidden.csv",
    text: chaseCardFile([
      {
        date: `${MONTH}-12`,
        postDate: `${MONTH}-13`,
        description: "SAMPLE HIDDEN CARD PAYMENT",
        category: "",
        type: "Payment",
        minor: 86_431,
        memo: "",
      },
    ]),
  },
];

/** Only on request, for a PR's Proof. */
async function picture(page: Page, name: string): Promise<void> {
  const folder = process.env.SANDBOX_SHOT_DIR;
  if (!folder) return;
  mkdirSync(folder, { recursive: true });
  // Next's dev badge floats over the page, and it isn't part of the app.
  await page.addStyleTag({ content: "nextjs-portal { display: none; }" });
  await page.screenshot({ path: join(folder, `${name}.png`), animations: "disabled" });
}

async function importFiles(page: Page, files: readonly SandboxFile[]): Promise<void> {
  // Waits for the page to go quiet, because a file chosen before React attaches is lost.
  await page.goto("/import", { waitUntil: "networkidle" });
  await page.locator('input[type="file"]').setInputFiles(
    files.map(({ name, text }) => ({ name, mimeType: "text/csv", buffer: Buffer.from(text) })),
  );
  await page.getByRole("button", { name: "Import", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Import Finished" })).toBeVisible();
}

const row = (page: Page, text: string): Locator =>
  page.getByRole("row").filter({ hasText: text });

async function edit(page: Page, text: string, change: (dialog: Locator) => Promise<void>) {
  await row(page, text).getByRole("button", { name: /^Edit / }).click();
  const dialog = page.getByRole("dialog");
  await change(dialog);
  await dialog.getByRole("button", { name: "Save Row" }).click();
  await expect(dialog).toBeHidden();
}

test("IMP-07: a hidden row is never a new row's other side", async ({ page }) => {
  await importFiles(page, [CHECKING]);
  await page.goto(`/transactions?month=${MONTH}`, { waitUntil: "networkidle" });
  for (const text of ["Online Transfer to", "SAMPLE HIDDEN COPY"]) {
    await edit(page, text, (dialog) => dialog.getByLabel("Hide this row from totals").check());
    await expect(row(page, text)).toHaveCount(0);
  }

  await importFiles(page, OTHER_SIDES);
  await page.goto(`/transactions?month=${MONTH}`, { waitUntil: "networkidle" });
  await page.getByLabel("Show Hidden").check();

  // The transfer's only other side is hidden, so the new row waits for the owner.
  await expect(row(page, "Online Transfer from")).toContainText("Needs Review");
  await expect(row(page, "Online Transfer from")).not.toContainText("Paired");
  await expect(row(page, "Online Transfer to")).toContainText("Hidden");
  await expect(row(page, "Online Transfer to")).not.toContainText("Paired");

  // The hidden copy doesn't put the payment in doubt, so it pairs with the row left.
  await expect(row(page, "SAMPLE HIDDEN CARD PAYMENT")).toContainText("Paired");
  await expect(row(page, "SAMPLE HIDDEN BILL")).toContainText("Paired");
  await expect(row(page, "SAMPLE HIDDEN COPY")).toContainText("Hidden");
  await expect(row(page, "SAMPLE HIDDEN COPY")).not.toContainText("Paired");
  await picture(page, "imp-07-hidden-rows");

  // A phone shows the same rows as cards.
  await page.setViewportSize(PHONE);
  const card = (text: string) => page.getByRole("listitem").filter({ hasText: text });
  await expect(card("Online Transfer from")).toContainText("Needs Review");
  await expect(card("Online Transfer to")).not.toContainText("Paired");
  await expect(card("SAMPLE HIDDEN CARD PAYMENT")).toContainText("Paired");
  await expect(card("SAMPLE HIDDEN COPY")).not.toContainText("Paired");
  await expectNoSidewaysScroll(page);
  await picture(page, "imp-07-hidden-rows-phone");
  await page.setViewportSize(DESKTOP);

  // Decided, so it isn't in the inbox for the flows after this one.
  await edit(page, "Online Transfer from", async (dialog) => {
    await dialog.getByLabel("Type").selectOption({ label: "Transfer" });
  });
});
