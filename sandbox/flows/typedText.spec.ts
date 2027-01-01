import { test } from "./test.ts";
import { addTypedRow, openEditRowInReview, takeOutTypedRow, typeAgainAndAgain } from "./typedRounds.ts";

test.beforeEach(addTypedRow);
test.afterEach(takeOutTypedRow);

test("text typed as Edit Row opens in the Review Inbox stays, on another machine", async ({ browser }) => {
  await typeAgainAndAgain(browser, "Edit Row", openEditRowInReview, 0.6);
});

/** New Trip reads nothing as it opens, so it's the form to compare the others with. */
test("text typed as New Trip opens stays", async ({ browser }) => {
  await typeAgainAndAgain(
    browser,
    "New Trip",
    async (page) => {
      await page.goto("/trips", { waitUntil: "networkidle" });
      await page.getByRole("button", { name: "New Trip" }).first().click();
      return [{ field: page.getByRole("dialog", { name: "New Trip" }).getByLabel("Name"), text: "Half a name" }];
    },
    0.4,
  );
});
