import { spawn, type ChildProcess } from "node:child_process";
import type { Browser } from "@playwright/test";
import { sessionFile } from "../users.ts";
import { addRows, monthsAgo, takeRowsOut } from "./ownerRows.ts";
import { expect, test, type Locator, type Page } from "./test.ts";
import { recordTyping, typingRecord } from "./typingRecord.ts";

/**
 * Starts a browser session, loads a page, opens a form and types in it at once, again and
 * again, to catch the moment typed text is lost. It has only been lost on GitHub's machines.
 * It wasn't in 1,432 rounds on a page that stayed open, or in 2,382 on a page loaded afresh.
 * What the flows have and those rounds didn't: a session of its own, with nothing cached.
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

/** Keeps the machine busy, as it may have been when text was lost. Only on GitHub's. */
const BUSY_PROCESSES = process.env.CI ? 4 : 0;

function makeBusy(): ChildProcess[] {
  return Array.from({ length: BUSY_PROCESSES }, () => spawn("yes", { stdio: "ignore" }));
}

/** Turns `busy` on for every second ten rounds, and off for the others. */
function setBusy(round: number, busy: ChildProcess[]): ChildProcess[] {
  if (round % 10 !== 0) return busy;
  stop(busy);
  return round % 20 === 10 ? makeBusy() : [];
}

function stop(busy: readonly ChildProcess[]): void {
  for (const process of busy) process.kill();
}

type Opening = (page: Page) => Promise<readonly Typed[]>;

/** One session from start to end. What it says when text was lost, and null when it stayed. */
async function typeOnce(browser: Browser, open: Opening, way: Way): Promise<string | null> {
  const context = await browser.newContext({ storageState: sessionFile("owner") });
  await recordTyping(context);
  const page = await context.newPage();
  const typed = await open(page);
  for (const one of typed) await enter(one, way);

  const values = () => Promise.all(typed.map(({ field }) => field.inputValue()));
  const atOnce = await values();
  await page.waitForTimeout(150);
  const later = await values();
  const stayed = typed.every(({ text }, index) => later[index] === text && atOnce[index] === text);
  const record = stayed
    ? null
    : `at once ${JSON.stringify(atOnce)}, later ${JSON.stringify(later)}\n${await typingRecord(page, 120)}\nEND`;
  await context.close();
  return record;
}

/** `open` loads the page and opens the form. `share` is this form's part of the time. */
export async function typeAgainAndAgain(browser: Browser, name: string, open: Opening, share = 1): Promise<void> {
  const time = ROUNDS_FOR_MS * share;
  test.setTimeout(time + 90_000);
  const rounds: Record<string, number> = {};
  const lost: Record<string, number> = {};
  const end = Date.now() + time;
  let busy: ChildProcess[] = [];

  try {
    for (let round = 0; Date.now() < end; round += 1) {
      busy = setBusy(round, busy);
      const way = WAYS[round % WAYS.length];
      const kind = busy.length > 0 ? `${way}, busy` : way;
      rounds[kind] = (rounds[kind] ?? 0) + 1;
      const record = await typeOnce(browser, open, way);
      if (record === null) continue;
      lost[kind] = (lost[kind] ?? 0) + 1;
      console.log(`LOST in ${name}, round ${round + 1}, by ${kind}: ${record}`);
    }
  } finally {
    stop(busy);
    console.log(`TYPED in ${name}: rounds ${JSON.stringify(rounds)}, lost ${JSON.stringify(lost)}`);
  }

  expect(lost, `text lost in ${name}`).toEqual({});
}

/** Edit Row from the Review Inbox, with no wait for the page to go quiet, as the flows that lost text. */
export async function openEditRowInReview(page: Page): Promise<readonly Typed[]> {
  await page.goto("/review");
  await expect(page.getByRole("heading", { name: "Review Inbox" })).toBeVisible();
  const merchants = page.getByRole("region", { name: "Merchants" });
  // A click before React attaches does nothing. Open already, the group is left alone: a slow machine shows it late.
  const group = (expanded: boolean) => merchants.getByRole("button", { name: new RegExp(`^${SHOP}`), expanded });
  await expect(async () => {
    if (await group(false).isVisible()) await group(false).click({ timeout: 2_000 });
    await expect(group(true)).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 30_000 });
  await merchants.getByRole("button", { name: new RegExp(`^Change ${SHOP}`) }).first().click();
  return [{ field: page.getByRole("dialog").getByLabel("Label", { exact: true }), text: "Old name" }];
}
