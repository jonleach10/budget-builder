import type { Browser } from "@playwright/test";
import { sessionFile } from "../users.ts";
import { holdNextSave } from "./heldSaves.ts";
import { expect, test, type Locator, type Page } from "./test.ts";
import { recordTyping, typingRecord } from "./typingRecord.ts";

/**
 * Repeats the steps of the flows that lost typed text, each time in a browser session of its
 * own, up to the point where the text went missing. Nothing is saved, so the rows stay as
 * they are. Text has only been lost on GitHub's machines. It wasn't in 4,424 rounds on one
 * small row: not on a page that stayed open, on one loaded afresh, in a new session, or on a
 * busy machine. The flows that lost it had a large group open, and some had a save on its way.
 */

const ROUNDS_FOR_MS = Number(process.env.SANDBOX_TYPING_MS ?? 720_000);

/** `fill` is how the flows type: all at once. `keys` is how a person does. */
const WAYS = ["fill", "fill", "fill", "keys"] as const;
type Way = (typeof WAYS)[number];

export type Typed = { field: Locator; text: string };

async function enter({ field, text }: Typed, way: Way): Promise<void> {
  if (way === "fill") await field.fill(text);
  else await field.pressSequentially(text);
}

type Opened = { typed: readonly Typed[]; end?: () => Promise<void> };

/** Opens the form. `end` undoes what's still on its way, such as a save that's held. */
type Opening = (page: Page) => Promise<Opened>;

/** One session from start to end. What it says when text was lost, and null when it stayed. */
async function typeOnce(browser: Browser, open: Opening, way: Way): Promise<string | null> {
  const context = await browser.newContext({ storageState: sessionFile("owner") });
  await recordTyping(context);
  const page = await context.newPage();
  const { typed, end } = await open(page);
  for (const one of typed) await enter(one, way);

  const values = () => Promise.all(typed.map(({ field }) => field.inputValue()));
  const atOnce = await values();
  await page.waitForTimeout(150);
  const later = await values();
  const stayed = typed.every(({ text }, index) => later[index] === text && atOnce[index] === text);
  const record = stayed
    ? null
    : `at once ${JSON.stringify(atOnce)}, later ${JSON.stringify(later)}\n${await typingRecord(page, 120)}\nEND`;
  // A save that's held goes through when its page closes, and would change the rows.
  await end?.();
  await context.close();
  return record;
}

/** `open` loads the page and opens the form. `share` is this form's part of the time. */
export async function typeAgainAndAgain(browser: Browser, name: string, open: Opening, share = 1): Promise<void> {
  const time = ROUNDS_FOR_MS * share;
  test.setTimeout(time + 90_000);
  const rounds = { fill: 0, keys: 0 };
  const lost = { fill: 0, keys: 0 };
  const end = Date.now() + time;

  try {
    for (let round = 0; Date.now() < end; round += 1) {
      const way = WAYS[round % WAYS.length];
      rounds[way] += 1;
      const record = await typeOnce(browser, open, way);
      if (record === null) continue;
      lost[way] += 1;
      console.log(`LOST in ${name}, round ${round + 1}, by ${way}: ${record}`);
    }
  } finally {
    console.log(`TYPED in ${name}: rounds ${JSON.stringify(rounds)}, lost ${JSON.stringify(lost)}`);
  }

  expect(lost, `text lost in ${name}`).toEqual({ fill: 0, keys: 0 });
}

const merchants = (page: Page): Locator => page.getByRole("region", { name: "Merchants" });

/** Opens a merchant's group. A click before React attaches does nothing, and a slow machine shows a click late. */
async function openGroup(page: Page, name: string): Promise<void> {
  const group = (expanded: boolean) => merchants(page).getByRole("button", { name: new RegExp(`^${name}`), expanded });
  await expect(async () => {
    if (await group(false).isVisible()) await group(false).click({ timeout: 2_000 });
    await expect(group(true)).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 30_000 });
}

async function openReview(page: Page): Promise<void> {
  await page.goto("/review");
  await expect(page.getByRole("heading", { name: "Review Inbox" })).toBeVisible();
}

/** Of the group that shows: one being accepted stays in the page, hidden. */
async function changeFirstRow(page: Page): Promise<Locator> {
  await merchants(page).getByRole("button", { name: /^Change .+ from / }).filter({ visible: true }).first().click();
  return page.getByRole("dialog").getByLabel("Label", { exact: true });
}

/**
 * As "Change All gives every row in the group one label" starts, over Muster Drogerie. Its rows
 * have a label once that flow has run, so the machine that runs it takes another large group.
 */
export async function labelInLargeGroup(page: Page, name = "Muster Drogerie"): Promise<Opened> {
  await openReview(page);
  await openGroup(page, name);
  return { typed: [{ field: await changeFirstRow(page), text: "Old name" }] };
}

/** As "a late accept doesn't take the keyboard" starts. The accept is held, and never sent. */
export async function labelDuringAccept(page: Page): Promise<Opened> {
  await openReview(page);
  await openGroup(page, "SAMPLE MARKET");
  await merchants(page).getByLabel("Category").filter({ visible: true }).selectOption({ label: "Dining" });
  const save = await holdNextSave(page);
  await page.getByRole("button", { name: /^Accept \d+ Rows?$/ }).click();
  await save.sent;
  await openGroup(page, "Muster Tankstelle");
  return { typed: [{ field: await changeFirstRow(page), text: "Half " }], end: save.drop };
}
