import { test } from "./test.ts";
import { labelDuringAccept, labelInLargeGroup, typeAgainAndAgain } from "./typedRounds.ts";

test("a label typed as Edit Row opens over a large group stays", async ({ browser }) => {
  await typeAgainAndAgain(browser, "a large group", (page) => labelInLargeGroup(page), 0.3);
});

test("a label typed as Edit Row opens while an accept is on its way stays", async ({ browser }) => {
  await typeAgainAndAgain(browser, "a held accept", labelDuringAccept, 0.7);
});
