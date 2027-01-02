import { devices, expect, test, type Locator, type Page } from "@playwright/test";

/**
 * The two widths every flow in flow-list.md runs at. Flows run in desktop
 * Safari, so PHONE is a narrow window with a mouse; TOUCH_PHONE is a phone.
 */
export const DESKTOP = { width: 1280, height: 800 } as const;
export const PHONE = { width: 390, height: 844 } as const;

/** The narrowest window a screen has to fit without scrolling sideways. */
export const NARROWEST = { width: 320, height: 640 } as const;

const IPHONE = devices["iPhone 15"];

/**
 * A touch-only phone, whose main pointer is a finger. It keeps the project's
 * browser, since a test file can't change that.
 */
export const TOUCH_PHONE = {
  viewport: PHONE,
  userAgent: IPHONE.userAgent,
  deviceScaleFactor: IPHONE.deviceScaleFactor,
  isMobile: true,
  hasTouch: true,
} as const;

/**
 * Skips the rest of a flow where the sandbox browser can't emulate a touch-only
 * phone's pointer, and says why in the report.
 */
export async function skipUnlessTouchOnly(page: Page): Promise<void> {
  const coarse = await page.evaluate(() => window.matchMedia("(pointer: coarse)").matches);
  test.skip(!coarse, "The sandbox browser can't emulate a touch-only phone's pointer.");
}

export const WIDTHS = [
  { name: "desktop", viewport: DESKTOP },
  { name: "phone", viewport: PHONE },
] as const;

export type Width = (typeof WIDTHS)[number];

/** Desktop pictures keep their names, and phone ones end in "-phone". */
export function shotName(name: string, width: Width): string {
  return width.name === "phone" ? `${name}-phone` : name;
}

export async function expectNoSidewaysScroll(page: Page): Promise<void> {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow, "the page scrolls sideways").toBeLessThanOrEqual(0);
}

/** On a phone, buttons fill the width of what holds them, inside its padding. */
export async function expectFillsWidth(element: Locator): Promise<void> {
  const [width, room] = await element.evaluate((node) => {
    const parent = node.parentElement;
    if (parent === null) return [0, 1];
    const style = getComputedStyle(parent);
    return [
      node.getBoundingClientRect().width,
      parent.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight),
    ];
  });
  expect(Math.round(width), "fills the width").toBe(Math.round(room));
}

/**
 * On a phone the sidebar is a menu, opened at the top left. It closes after a
 * click on one of its screens.
 */
export async function openMenu(page: Page): Promise<Locator> {
  await page.getByRole("button", { name: "Toggle Sidebar" }).click();
  const menu = page.getByRole("dialog", { name: "Sidebar" });
  await expect(menu).toBeVisible();
  return menu;
}

/** Opens a screen from the phone's menu, as a phone user moves around. */
export async function openFromMenu(page: Page, screen: string): Promise<void> {
  const menu = await openMenu(page);
  await menu.getByRole("link", { name: screen, exact: true }).click();
  await expect(menu).toBeHidden();
  await expect(page.getByRole("heading", { level: 1, name: screen })).toBeVisible();
}

/**
 * Window widths to check a card at. The sidebar takes 256 pixels from 768 up, so a card has
 * its least room just there and on the narrowest phone.
 */
const NARROW_WINDOWS = [320, 360, 390, 767, 768, 800, 850, 900, 1000, 1056, 1104, 1280] as const;

/** Every two texts in the section that lie over each other, and every text past its edge. */
const crowded = (section: Locator): Promise<string[]> =>
  section.evaluate((card) => {
    // Lines of text overlap by a pixel or two when nothing is wrong.
    const MOST = 3;
    const scrolls = (from: Element): boolean => {
      for (let box: Element | null = from; box !== null && box !== card; box = box.parentElement) {
        if (["auto", "scroll"].includes(getComputedStyle(box).overflowX)) return true;
      }
      return false;
    };

    const texts: { says: string; lines: DOMRect[] }[] = [];
    const walker = document.createTreeWalker(card, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const { parentElement: holder, textContent } = walker.currentNode;
      const says = (textContent ?? "").trim();
      if (says === "" || holder === null || !holder.checkVisibility() || holder.closest(".sr-only") || scrolls(holder)) continue;
      const range = document.createRange();
      range.selectNodeContents(walker.currentNode);
      texts.push({ says, lines: [...range.getClientRects()] });
    }

    const edge = card.getBoundingClientRect().right;
    const past = texts
      .filter(({ lines }) => lines.some((line) => line.right > edge + 1))
      .map(({ says }) => `"${says}" runs out`);
    const over = (one: DOMRect, other: DOMRect) =>
      Math.min(one.right, other.right) - Math.max(one.left, other.left) > MOST &&
      Math.min(one.bottom, other.bottom) - Math.max(one.top, other.top) > MOST;
    const together = texts.flatMap((one, index) =>
      texts
        .slice(index + 1)
        .filter((other) => one.lines.some((line) => other.lines.some((next) => over(line, next))))
        .map((other) => `"${one.says}" and "${other.says}"`),
    );
    return [...past, ...together];
  });

/** At every width, no text in the section covers another or runs past its edge. */
export async function expectTextsApart(page: Page, section: Locator): Promise<void> {
  for (const width of NARROW_WINDOWS) {
    await page.setViewportSize({ width, height: 800 });
    expect.soft(await crowded(section), `at ${width}`).toEqual([]);
  }
}
