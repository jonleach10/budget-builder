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
 * Every word in the section that's broken over two lines, which is what a column too narrow
 * for it does. One of more than 12 letters may break, and so may any at a dash, dot or slash.
 * A wide table that scrolls in its own box isn't looked at.
 */
export const brokenWords = (section: Locator): Promise<string[]> =>
  section.evaluate((root) => {
    const LONGEST = 12;
    const scrolls = (from: Element): boolean => {
      for (let box: Element | null = from; box !== null && box !== root; box = box.parentElement) {
        if (["auto", "scroll"].includes(getComputedStyle(box).overflowX)) return true;
      }
      return false;
    };
    const broken: string[] = [];
    const texts = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    while (texts.nextNode()) {
      const text = texts.currentNode;
      const holder = text.parentElement;
      if (holder === null || !holder.checkVisibility() || holder.closest(".sr-only") || scrolls(holder)) continue;
      for (const { 0: word, index } of (text.textContent ?? "").matchAll(/[\p{L}\p{N}]+/gu)) {
        if (word.length > LONGEST) continue;
        const range = document.createRange();
        range.setStart(text, index);
        range.setEnd(text, index + word.length);
        const lines = new Set([...range.getClientRects()].map(({ top }) => Math.round(top))).size;
        if (lines > 1) broken.push(`"${word}" on ${lines} lines`);
      }
    }
    return broken;
  });
