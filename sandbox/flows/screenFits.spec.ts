import { SCREENS } from "./sidebar.ts";
import { expect, test } from "./test.ts";

/**
 * NAV-01: no screen scrolls sideways. A wide table scrolls in its own box instead, so the
 * screen's buttons stay in the window. The room is smallest from 768 up, beside the sidebar.
 */

const WINDOWS = [320, 390, 767, 768, 900, 1024, 1200, 1280, 1366, 1440];

for (const [name, path] of SCREENS) {
  test(`NAV-01 ${name} fits the window at every width`, async ({ page }) => {
    await page.goto(path, { waitUntil: "networkidle" });
    await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();

    // Wider, then narrower again: a chart drawn in a wide window can hold its old width open.
    for (const width of [...WINDOWS, ...WINDOWS.toReversed()]) {
      await page.setViewportSize({ width, height: 800 });
      const past = await page.evaluate(() => {
        const beyond = (box: Element) => box.scrollWidth - box.clientWidth;
        // The innermost main area scrolls by itself, so the page alone wouldn't show it.
        const screen = [...document.querySelectorAll("main")].at(-1);
        return { page: beyond(document.documentElement), screen: screen ? beyond(screen) : "no main area" };
      });
      expect.soft(past, `at ${width}`).toEqual({ page: 0, screen: 0 });
    }
  });
}
