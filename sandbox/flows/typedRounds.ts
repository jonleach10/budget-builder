import { addRows, monthsAgo, takeRowsOut } from "./ownerRows.ts";
import { expect, test, type Locator, type Page } from "./test.ts";
import { typingRecord } from "./typingRecord.ts";

/**
 * Loads a page, opens a form and types in it at once, again and again, to catch the moment
 * typed text is lost. It has only been lost on GitHub's machines, and each time in a form's
 * first opening after its page had loaded. So every round starts with a load.
 */

const ROUNDS_FOR_MS = Number(process.env.SANDBOX_TYPING_MS ?? 720_000);

/** `fill` is how the flows type: all at once. `keys` is how a person does. */
const WAYS = ["fill", "fill", "fill", "keys"] as const;
type Way = (typeof WAYS)[number];

export const MONTH = monthsAgo(44);
export const SHOP = "SAMPLE TYPED ROW";
const ROW = "00000000-0000-4000-8000-00000000f095";

export function addTypedRow(): void {
  takeOutTypedRow();
  addRows([{ id: ROW, lastFour: "2222", postedOn: `${MONTH}-12`, minor: -60_000, description: SHOP }]);
}

export function takeOutTypedRow(): void {
  takeRowsOut([ROW]);
}

export type Typed = { field: Locator; text: string };

async function enter({ field, text }: Typed, way: Way): Promise<void> {
  if (way === "fill") await field.fill(text);
  else await field.pressSequentially(text);
}

/** `open` loads the page and opens the form. `share` is this form's part of the time. */
export async function typeAgainAndAgain(
  page: Page,
  name: string,
  open: () => Promise<readonly Typed[]>,
  share = 1,
): Promise<void> {
  const time = ROUNDS_FOR_MS * share;
  test.setTimeout(time + 60_000);
  const rounds = { fill: 0, keys: 0 };
  const lost = { fill: 0, keys: 0 };
  const end = Date.now() + time;

  for (let round = 0; Date.now() < end; round += 1) {
    const way = WAYS[round % WAYS.length];
    rounds[way] += 1;
    const typed = await open();
    for (const one of typed) await enter(one, way);
    const values = () => Promise.all(typed.map(({ field }) => field.inputValue()));
    const atOnce = await values();
    await page.waitForTimeout(150);
    const later = await values();

    if (typed.some(({ text }, index) => later[index] !== text || atOnce[index] !== text)) {
      lost[way] += 1;
      if (lost.fill + lost.keys <= 5) {
        console.log(
          `LOST in ${name}, round ${round + 1}, by ${way}: at once ${JSON.stringify(atOnce)}, later ${JSON.stringify(later)}\n${await typingRecord(page, 120)}\nEND`,
        );
      }
    }
  }

  console.log(
    `TYPED in ${name}: fill ${rounds.fill} rounds, ${lost.fill} lost. Keys ${rounds.keys} rounds, ${lost.keys} lost.`,
  );
  expect(lost, `text lost in ${name}`).toEqual({ fill: 0, keys: 0 });
}

/** Edit Row from the Review Inbox, with no wait for the page to go quiet, as the flows that lost text. */
export async function openEditRowInReview(page: Page): Promise<readonly Typed[]> {
  await page.goto("/review");
  await expect(page.getByRole("heading", { name: "Review Inbox" })).toBeVisible();
  const merchants = page.getByRole("region", { name: "Merchants" });
  // A click before React attaches does nothing, and would end the whole experiment.
  await expect(async () => {
    await merchants.getByRole("button", { name: new RegExp(`^${SHOP}`), expanded: false }).click({ timeout: 2_000 });
    await expect(merchants.getByRole("button", { name: new RegExp(`^${SHOP}`), expanded: true })).toBeVisible({ timeout: 2_000 });
  }).toPass();
  await merchants.getByRole("button", { name: new RegExp(`^Change ${SHOP}`) }).first().click();
  return [{ field: page.getByRole("dialog").getByLabel("Label", { exact: true }), text: "Old name" }];
}
