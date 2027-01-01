import { addRows, monthsAgo, splitRow, sql, takeRowsOut, USER } from "./ownerRows.ts";
import { expect, test, type Locator, type Page } from "./test.ts";
import { typingRecord } from "./typingRecord.ts";

/**
 * Opens a form and types in it as it opens, again and again, to catch the moment typed text
 * is lost. It has only been lost on GitHub's machines. Edit Row and the Split form read
 * something as they open. New Trip reads nothing, so it's the one to compare them with.
 */

const MONTH = monthsAgo(44);
const ROW = "00000000-0000-4000-8000-00000000f095";
/** The row list has a Split button only for a shop that was split before. One bill fills in nothing. */
const SPLIT_BEFORE = "00000000-0000-4000-8000-00000000f096";
const SHOP = "SAMPLE TYPED ROW";

const ROUNDS_FOR_MS = Number(process.env.SANDBOX_TYPING_MS ?? 240_000);

/** `fill` is how the flows type: all at once. `keys` is how a person does. */
const WAYS = ["fill", "keys"] as const;
type Way = (typeof WAYS)[number];

async function enter(field: Locator, text: string, way: Way): Promise<void> {
  if (way === "fill") await field.fill(text);
  else await field.pressSequentially(text);
}

type Opened = { dialog: Locator; fields: readonly { field: Locator; text: string }[] };

/** Opens, types and closes until the time is up, and says how often text was lost. */
async function typeAgainAndAgain(page: Page, name: string, open: () => Promise<Opened>): Promise<void> {
  test.setTimeout(ROUNDS_FOR_MS + 60_000);
  const rounds = { fill: 0, keys: 0 };
  const lost = { fill: 0, keys: 0 };
  const end = Date.now() + ROUNDS_FOR_MS;

  while (Date.now() < end) {
    const way = WAYS[(rounds.fill + rounds.keys) % WAYS.length];
    rounds[way] += 1;
    const { dialog, fields } = await open();
    for (const { field, text } of fields) await enter(field, text, way);
    const atOnce = await Promise.all(fields.map(({ field }) => field.inputValue()));
    await page.waitForTimeout(120);
    const later = await Promise.all(fields.map(({ field }) => field.inputValue()));

    if (fields.some(({ text }, index) => later[index] !== text || atOnce[index] !== text)) {
      lost[way] += 1;
      if (lost.fill + lost.keys <= 4) {
        console.log(
          `LOST in ${name}, round ${rounds.fill + rounds.keys}, by ${way}: at once ${JSON.stringify(atOnce)}, later ${JSON.stringify(later)}\n${await typingRecord(page)}\nEND`,
        );
      }
    }
    await dialog.getByRole("button", { name: "Cancel" }).click();
    await expect(dialog).toHaveCount(0);
  }

  console.log(
    `TYPED in ${name}: fill ${rounds.fill} rounds, ${lost.fill} lost. Keys ${rounds.keys} rounds, ${lost.keys} lost.`,
  );
  expect(lost, `text lost in ${name}`).toEqual({ fill: 0, keys: 0 });
}

const takeOut = () => takeRowsOut([ROW, SPLIT_BEFORE]);

test.beforeEach(() => {
  takeOut();
  addRows([
    { id: ROW, lastFour: "2222", postedOn: `${MONTH}-12`, minor: -60_000, description: SHOP },
    { id: SPLIT_BEFORE, lastFour: "2222", postedOn: `${monthsAgo(45)}-12`, minor: -3_000, description: SHOP },
  ]);
  splitRow(SPLIT_BEFORE, [["Snacks", -2_000, "Groceries"], ["Postcards", -1_000, null]]);
});
test.afterEach(takeOut);

test("text typed as Edit Row opens in the Review Inbox stays", async ({ page }) => {
  await page.goto("/review", { waitUntil: "networkidle" });
  const merchants = page.getByRole("region", { name: "Merchants" });
  await merchants.getByRole("button", { name: new RegExp(`^${SHOP}`) }).click();

  await typeAgainAndAgain(page, "Edit Row", async () => {
    await merchants.getByRole("button", { name: new RegExp(`^Change ${SHOP}`) }).first().click();
    const dialog = page.getByRole("dialog", { name: "Edit Row" });
    return { dialog, fields: [{ field: dialog.getByLabel("Label", { exact: true }), text: "Old name" }] };
  });
});

test("text typed as the Split form opens stays", async ({ page }) => {
  await page.goto(`/transactions?month=${MONTH}`, { waitUntil: "networkidle" });

  await typeAgainAndAgain(page, "Split Row", async () => {
    await page.getByRole("button", { name: new RegExp(`^Split ${SHOP}`) }).click();
    const dialog = page.getByRole("dialog", { name: "Split Row" });
    return {
      dialog,
      fields: [
        { field: dialog.getByLabel(/^Label of part 1/), text: "Seats" },
        { field: dialog.getByLabel(/^Amount of part 1/), text: "450" },
      ],
    };
  });
});

test("text typed as New Trip opens stays", async ({ page }) => {
  await page.goto("/trips", { waitUntil: "networkidle" });

  await typeAgainAndAgain(page, "New Trip", async () => {
    await page.getByRole("button", { name: "New Trip" }).first().click();
    const dialog = page.getByRole("dialog", { name: "New Trip" });
    return { dialog, fields: [{ field: dialog.getByLabel("Name"), text: "Half a name" }] };
  });
  expect(sql(`select count(*) from public.trips where user_id = ${USER} and name = 'Half a name'`)).toBe("0");
});
