import { addRows, monthsAgo, sql, takeRowsOut, USER } from "./ownerRows.ts";
import { expect, test } from "./test.ts";
import { typeAgainAndAgain } from "./typedRounds.ts";

const MONTH = monthsAgo(44);
const ROW = "00000000-0000-4000-8000-00000000f095";
const TRIP = "Sample Typed Trip";

function takeOut(): void {
  takeRowsOut([ROW]);
  sql(`delete from public.trips where user_id = ${USER} and name = '${TRIP}'`);
}

test.beforeEach(() => {
  takeOut();
  addRows([{ id: ROW, lastFour: "2222", postedOn: `${MONTH}-12`, minor: -60_000, description: "SAMPLE TYPED ROW", category: "Entertainment" }]);
  sql(`insert into public.trips (user_id, name) values (${USER}, '${TRIP}')`);
});
test.afterEach(takeOut);

/** As TRP-09 starts, which lost the amount typed right after the label. */
test("an amount typed as the Split form opens over Edit Row stays", async ({ browser }) => {
  await typeAgainAndAgain(browser, "the Split form", async (page) => {
    await page.goto(`/transactions?month=${MONTH}`, { waitUntil: "networkidle" });
    await expect(page.getByRole("heading", { level: 1, name: "Transactions" })).toBeVisible();
    await page.getByRole("button", { name: "Edit SAMPLE TYPED ROW", exact: true }).click();
    await page.getByRole("dialog", { name: "Edit Row" }).getByRole("button", { name: "Split...", exact: true }).click();
    const form = page.getByRole("dialog", { name: "Split Row" });
    return {
      typed: [
        { field: form.getByLabel(/^Label of part 1/), text: "Seats" },
        { field: form.getByLabel(/^Amount of part 1/), text: "450" },
      ],
    };
  });
});
