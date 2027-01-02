import { AxeBuilder } from "@axe-core/playwright";
import { newlyUndecided, problemsOn, seriousFindings, undecidedText } from "../accessibility.ts";
import { KNOWN_ON_SCREENS, KNOWN_UNDECIDED } from "./knownFindings.ts";
import type { ScreenName } from "./screenList.ts";
import { expect, type Page } from "./test.ts";
import { type Width, WIDTHS } from "./widths.ts";

/** WCAG 2.2 AA, and axe's own good practice. Its 24-pixel target rule only runs when 2.2 is asked for. */
const STANDARD = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"];

function widthOf(page: Page): Width["name"] {
  const width = WIDTHS.find(({ viewport }) => viewport.width === page.viewportSize()?.width);
  if (width === undefined) throw new Error("A screen is scanned at one of the widths in widths.ts.");
  return width.name;
}

/** A color halfway through a change would be measured as it is at that moment. */
async function settle(page: Page): Promise<void> {
  await page.evaluate(async () => {
    const ending = document.getAnimations().filter((one) => one.effect?.getComputedTiming().endTime !== Infinity);
    await Promise.allSettled(ending.map(({ finished }) => finished));
  });
}

/**
 * Scans the screen that's open, at the width it's open at, and compares what's serious or
 * critical with the screen's known list. One message for each difference, and for each new
 * reason axe can't tell the contrast of a text.
 */
export async function scan(page: Page, screen: ScreenName): Promise<{ problems: string[]; unchecked: string[] }> {
  const width = widthOf(page);
  await settle(page);
  // In development mode, Next's own badge and crash report sit on top of the app.
  const axe = new AxeBuilder({ page }).exclude("nextjs-portal").withTags(STANDARD);
  const { violations, passes, incomplete } = await axe.analyze();
  // No faults on a page where nothing was checked would look the same as a good screen.
  expect(passes.map(({ id }) => id)).toContain("color-contrast");

  const where = `${screen} on a ${width}`;
  const undecided = undecidedText(incomplete);
  for (const { reason, element } of undecided) console.log(`${where}: axe can't tell the contrast (${reason}) of ${element}`);

  const known = Object.entries(KNOWN_ON_SCREENS[screen] ?? {})
    .filter(([, widths]) => widths.includes(width))
    .map(([rule]) => rule);
  return {
    problems: problemsOn(where, seriousFindings(violations), known),
    unchecked: newlyUndecided(where, undecided, KNOWN_UNDECIDED[screen] ?? []),
  };
}

/** The test fails, and goes on, so a flow that scans a screen on its way still checks the rest. */
export async function expectAccessible(page: Page, screen: ScreenName): Promise<void> {
  const { problems, unchecked } = await scan(page, screen);
  expect.soft(unchecked, unchecked.join("\n\n")).toEqual([]);
  expect.soft(problems, problems.join("\n\n")).toEqual([]);
}
