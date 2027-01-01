import { test } from "./test.ts";
import { addTypedRow, openEditRowInReview, takeOutTypedRow, typeAgainAndAgain } from "./typedRounds.ts";

test.beforeEach(addTypedRow);
test.afterEach(takeOutTypedRow);

test("text typed as Edit Row opens in the Review Inbox stays", async ({ page }) => {
  await typeAgainAndAgain(page, "Edit Row", () => openEditRowInReview(page));
});
