import { monthsAgo } from "./ownerRows.ts";
import { expect, test, type Page } from "./test.ts";
import { expectNoSidewaysScroll } from "./widths.ts";

/**
 * OVR-01: the month's figures stay inside their cards at every window width. The sidebar takes
 * 256 pixels from 768 up, so the room for the cards is smallest just there, not on a phone.
 */

const WINDOWS = [320, 390, 600, 767, 768, 820, 900, 1024, 1100, 1280];

/** Every text in the month's figures that runs past the inside of its card. */
const runningOut = (page: Page) =>
  page.getByRole("region", { name: "Month summary" }).evaluate((summary) => {
    const out: string[] = [];
    const texts = document.createTreeWalker(summary, NodeFilter.SHOW_TEXT);
    while (texts.nextNode()) {
      const text = texts.currentNode;
      const card = text.parentElement?.closest(".shadow-glass");
      if (!card || text.textContent?.trim() === "") continue;
      const range = document.createRange();
      range.selectNodeContents(text);
      const inside = card.getBoundingClientRect().right - parseFloat(getComputedStyle(card).paddingRight);
      const past = range.getBoundingClientRect().right - inside;
      if (past > 1) out.push(`${text.textContent} by ${Math.round(past)}`);
    }
    return out;
  });

/** Every two figures of the first card that touch or lie over each other. */
const touching = (page: Page) =>
  page.getByRole("region", { name: "Month summary" }).evaluate((summary) => {
    const boxes = [...(summary.firstElementChild?.children ?? [])].map((one) => {
      const range = document.createRange();
      range.selectNodeContents(one);
      return { says: one.textContent ?? "", box: range.getBoundingClientRect() };
    });
    return boxes.flatMap((one, index) =>
      boxes
        .slice(index + 1)
        .filter(
          ({ box }) =>
            box.left < one.box.right && one.box.left < box.right && box.top < one.box.bottom && one.box.top < box.bottom,
        )
        .map(({ says }) => `${one.says} and ${says}`),
    );
  });

for (const view of ["us", "germany", "combined"]) {
  test(`OVR-01 the ${view} figures stay inside their cards at every width`, async ({ page }) => {
    for (const month of [monthsAgo(1), monthsAgo(0)]) {
      await page.goto(`/?month=${month}&view=${view}`);
      await expect(page.getByRole("region", { name: "Month summary" })).toBeVisible();
      for (const width of WINDOWS) {
        await page.setViewportSize({ width, height: 800 });
        expect.soft(await runningOut(page), `${month} at ${width}`).toEqual([]);
        expect.soft(await touching(page), `${month} at ${width}`).toEqual([]);
        await expectNoSidewaysScroll(page);
      }
    }
  });
}
