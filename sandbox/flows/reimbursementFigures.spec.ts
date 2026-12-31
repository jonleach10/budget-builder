import { execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { OWNER } from "../users.ts";
import { expect, test, type Page } from "./test.ts";
import { expectNoSidewaysScroll, shotName, WIDTHS } from "./widths.ts";

/**
 * RMB-03: money paid back counts in every figure, read through Supabase's own
 * API. No screen makes a reimbursement yet, so the rows and the link go straight
 * into the sandbox's database, in months long before the seed's.
 */

const DB_CONTAINER = "supabase_db_budget-builder-sandbox";
const DINNER = "00000000-0000-4000-8000-00000000f031";
const FRIEND = "00000000-0000-4000-8000-00000000f032";
const USER = `(select id from auth.users where email = '${OWNER.email}')`;

function monthsAgo(count: number): string {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - count, 1)).toISOString().slice(0, 7);
}

const PAID = monthsAgo(30);
const PAID_BACK = monthsAgo(29);

function sql(text: string): string {
  return execFileSync(
    "docker",
    ["exec", DB_CONTAINER, "psql", "-U", "supabase_admin", "-d", "postgres", "-v", "ON_ERROR_STOP=1", "-qAt", "-c", text],
    { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] },
  ).trim();
}

const accountId = (lastFour: string) =>
  `(select id from public.accounts where user_id = ${USER} and last_four = '${lastFour}')`;

/** Saves the reimbursement's payments as the app will, as the signed-in owner. */
function choosePayments(links: readonly object[]): void {
  sql(`
    begin;
    select set_config('request.jwt.claims',
      json_build_object('sub', ${USER}, 'role', 'authenticated', 'aal', 'aal2')::text, true);
    set local role authenticated;
    select public.set_reimbursement('${FRIEND}', '${JSON.stringify(links)}');
    commit;`);
}

const takeRowsOut = () =>
  sql(`delete from public.transactions where id in ('${DINNER}', '${FRIEND}')`);

test.beforeEach(() => {
  takeRowsOut();
  sql(`
    insert into public.transactions (id, user_id, account_id, fingerprint, posted_on, amount_minor, currency,
      description, base_amount_minor, base_currency, base_rate, type, category_id)
    values
      ('${DINNER}', ${USER}, ${accountId("1111")}, 'paid-back-dinner', '${PAID}-28', -20000, 'USD',
        'SAMPLE SHARED DINNER', -20000, 'USD', '1', 'spending',
        (select id from public.categories where user_id = ${USER} and name = 'Dining')),
      ('${FRIEND}', ${USER}, ${accountId("4444")}, 'paid-back-friend', '${PAID_BACK}-03', 10000, 'USD',
        'SAMPLE FRIEND', 10000, 'USD', '1', null, null);`);
});

test.afterAll(takeRowsOut);

/** Only on request, for a PR's Proof. */
async function picture(page: Page, name: string): Promise<void> {
  const folder = process.env.SANDBOX_SHOT_DIR;
  if (!folder) return;
  mkdirSync(folder, { recursive: true });
  // Next's dev badge floats over the page, and it isn't part of the app.
  await page.addStyleTag({ content: "nextjs-portal { display: none; }" });
  await page.screenshot({ path: join(folder, `${name}.png`), animations: "disabled" });
}

async function expectFigure(page: Page, label: string, value: string): Promise<void> {
  const summary = page.getByRole("region", { name: "Month summary" });
  // The figure stands beside its label, in the same box.
  await expect(summary.getByText(label, { exact: true }).locator("..")).toContainText(value);
}

async function openOverview(page: Page, month: string): Promise<void> {
  await page.goto(`/?month=${month}&view=us`);
  await expect(page.getByRole("region", { name: "Month summary" })).toBeVisible();
}

for (const width of WIDTHS) {
  test(`RMB-03 money paid back comes off its payment, at ${width.name} width`, async ({ page }) => {
    await page.setViewportSize(width.viewport);

    // Waiting for its payment, it's income in its own month.
    choosePayments([]);
    await openOverview(page, PAID_BACK);
    await expectFigure(page, "Income", "$100.00");
    await openOverview(page, PAID);
    await expectFigure(page, "Spent", "$200.00");

    choosePayments([{ payment_id: DINNER, amount_minor: 10000, counted_minor: 10000 }]);
    await openOverview(page, PAID_BACK);
    await expectFigure(page, "Income", "$0.00");
    await openOverview(page, PAID);
    await expectFigure(page, "Spent", "$100.00");
    await expectFigure(page, "Net Saved", "-$100.00");

    // Budget counts $100.00, and the row under it keeps the bank's amount.
    await page.goto(`/budget?month=${PAID}&view=us`, { waitUntil: "networkidle" });
    const toggle = page.getByRole("button", { name: "Dining transactions" });
    await expect(page.locator("tr, li").filter({ has: toggle })).toContainText("$100.00");
    await toggle.click();
    await expect(page.getByText("-$200.00").filter({ visible: true })).toHaveCount(1);
    await expectNoSidewaysScroll(page);
    await picture(page, shotName("rmb-03-paid-back", width));

    await page.goto(`/accounts?account=${sql(`select ${accountId("1111")}`)}&from=${PAID}&to=${PAID}`);
    await expect(page.getByRole("img", { name: /^Spending by category, \$100\.00 in all\./ })).toBeVisible();
  });
}
