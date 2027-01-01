import { test } from "./test.ts";
import { addTypedRow, MONTH, SHOP, takeOutTypedRow, typeAgainAndAgain } from "./typedRounds.ts";

test.beforeEach(addTypedRow);
test.afterEach(takeOutTypedRow);

/** The Split form over Edit Row, as in TRP-09, which lost the amount typed after the label. */
test("text typed as the Split form opens stays", async ({ browser }) => {
  await typeAgainAndAgain(browser, "Split Row", async (page) => {
    await page.goto(`/transactions?month=${MONTH}`, { waitUntil: "networkidle" });
    await page.getByRole("button", { name: `Edit ${SHOP}`, exact: true }).click();
    const editRow = page.getByRole("dialog", { name: "Edit Row" });
    await editRow.getByRole("button", { name: "Split...", exact: true }).click();
    const form = page.getByRole("dialog", { name: "Split Row" });
    return [
      { field: form.getByLabel(/^Label of part 1/), text: "Seats" },
      { field: form.getByLabel(/^Amount of part 1/), text: "450" },
    ];
  });
});
