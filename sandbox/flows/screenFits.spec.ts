import { SCREENS } from "./sidebar.ts";
import { expect, test, type Page } from "./test.ts";
import { brokenWords } from "./widths.ts";

/**
 * NAV-01: no screen scrolls sideways, nothing to click or type in is cut off, and no column is so
 * narrow that it breaks a word. A wide table scrolls in its own box instead, so the screen's
 * buttons stay in the window. The room is smallest from 768 up, beside the sidebar.
 */

const WINDOWS = [320, 390, 767, 768, 900, 1024, 1200, 1280, 1366, 1440];

const REVIEW_SECTIONS = ["no-merchant", "transfers", "duplicates", "reimbursements"].map(
  (section) => [`Review Inbox, ${section}`, `/review?section=${section}`] as const,
);

/**
 * How far the page and the screen are too wide, and each control whose side is cut off where
 * nobody can scroll to it. The innermost main area scrolls by itself, so the page alone
 * wouldn't show it.
 */
function pastTheEdge(page: Page) {
  return page.evaluate(() => {
    const beyond = (box: Element) => box.scrollWidth - box.clientWidth;
    const screen = [...document.querySelectorAll("main")].at(-1);
    if (!screen) throw new Error("There's no main area.");

    const edgeFor = (control: Element) => {
      for (let box = control.parentElement; box !== null && box !== screen; box = box.parentElement) {
        const { overflowX } = getComputedStyle(box);
        if (overflowX === "auto" || overflowX === "scroll") return Infinity;
        if (overflowX !== "visible") return box.getBoundingClientRect().right;
      }
      return screen.getBoundingClientRect().right;
    };
    const cutOff = [...screen.querySelectorAll("a, button, input, select, textarea, summary")]
      .filter((control) => control.checkVisibility() && control.getBoundingClientRect().width > 2)
      .map((control) => ({ control, by: Math.round(control.getBoundingClientRect().right - edgeFor(control)) }))
      .filter(({ by }) => by > 1)
      .map(({ control, by }) => `${control.getAttribute("aria-label") ?? (control.textContent || control.id)} by ${by}`);

    return { page: beyond(document.documentElement), screen: beyond(screen), cutOff };
  });
}

for (const [name, path] of [...SCREENS, ...REVIEW_SECTIONS]) {
  test(`NAV-01 ${name} fits the window at every width`, async ({ page }) => {
    await page.goto(path, { waitUntil: "networkidle" });
    await expect(page.getByRole("heading", { level: 1, name: name.split(",")[0] })).toBeVisible();

    // Wider, then narrower again: a chart drawn in a wide window can hold its old width open.
    for (const width of [...WINDOWS, ...WINDOWS.toReversed()]) {
      await page.setViewportSize({ width, height: 800 });
      expect.soft(await pastTheEdge(page), `at ${width}`).toEqual({ page: 0, screen: 0, cutOff: [] });
      expect.soft(await brokenWords(page.getByRole("main").last()), `at ${width}`).toEqual([]);
    }
  });
}
