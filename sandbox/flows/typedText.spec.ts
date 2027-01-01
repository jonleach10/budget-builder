import { test } from "./test.ts";
import { labelInLargeGroup, typeAgainAndAgain } from "./typedRounds.ts";

test("a label typed as Edit Row opens over a large group stays, on another machine", async ({ browser }) => {
  await typeAgainAndAgain(browser, "a large group", (page) => labelInLargeGroup(page, "Muster Tankstelle"));
});
