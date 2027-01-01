import type { Surface } from "../colorTokens.ts";
import { type Color, luminance, parseColor } from "../contrast.ts";
import { type Paint, surfaceIn } from "../paint.ts";
import { firstPixel } from "../pixel.ts";
import type { Locator, Page } from "./test.ts";

/** An element and everything around it, from the outermost one in, as each is drawn when nothing has the focus. */
export function paintsOf(element: Locator): Promise<Paint[]> {
  return element.evaluate(async (node) => {
    // A focus ring would hide the edge, and a change of color may still be running.
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    await Promise.allSettled(node.getAnimations().map(({ finished }) => finished));

    const paints = [];
    for (let each: Element | null = node; each !== null; each = each.parentElement) {
      const style = getComputedStyle(each);
      const hasBorder = style.borderTopStyle !== "none" && parseFloat(style.borderTopWidth) > 0;
      paints.unshift({
        background: style.backgroundColor,
        shadow: style.boxShadow,
        border: hasBorder ? style.borderTopColor : "",
      });
    }
    return paints;
  });
}

/** The app's two kinds of glass: a card, and a dialog. */
const PANELS = [
  { name: "card", classes: "bg-card shadow-glass", left: 40 },
  { name: "dialog", classes: "bg-popover shadow-modal", left: 560 },
] as const;
const TOP = 40;
/** A badge starts here in a card on a laptop. */
const PADDING = 24;

/** Draws both on top of the open page, each with a badge in its top corner, where the glow is strongest. */
async function drawGlass(page: Page): Promise<void> {
  await page.evaluate(
    ({ panels, top, padding }) => {
      const box = (parent: Element, name: string, classes: string, style: Record<string, string>) => {
        const element = document.createElement("div");
        element.className = classes;
        element.dataset.glass = name;
        Object.assign(element.style, { position: "absolute", ...style });
        parent.append(element);
        return element;
      };
      const canvas = box(document.body, "canvas", "bg-background", { position: "fixed", inset: "0", zIndex: "2147483647" });
      for (const { name, classes, left } of panels) {
        const panel = box(canvas, name, classes, { left: `${left}px`, top: `${top}px`, width: "480px", height: "400px" });
        const badge = { left: `${padding}px`, top: `${padding}px`, width: "100px", height: "22px" };
        box(panel, `${name} badge`, "bg-accent", badge);
      }
    },
    { panels: PANELS, top: TOP, padding: PADDING },
  );
}

export type Glass = {
  /** What text and icons are measured on. */
  surfaces: readonly Surface[];
  /** The same badges in a picture, each with the colors it has to lie between. */
  pictured: readonly { name: string; seen: Color; darkest: Color; lightest: Color }[];
};

/**
 * The darkest glass is a panel with no glow, and the lightest a badge with the glow
 * at full strength, which is a little more than any card's padding lets through.
 * Covers the open page, so it comes last in a test.
 */
export async function glassOn(page: Page): Promise<Glass> {
  await drawGlass(page);
  const colors: Color[] = [];
  const pictured = [];
  for (const { name, left } of PANELS) {
    const badge = await paintsOf(page.locator(`[data-glass="${name} badge"]`));
    const [darkest, lightest] = [surfaceIn(badge, "none"), surfaceIn(badge, "full")];
    const clip = { x: left + PADDING + 8, y: TOP + PADDING + 4, width: 1, height: 1 };
    pictured.push({ name: `${name} badge`, seen: firstPixel(await page.screenshot({ clip, scale: "css" })), darkest, lightest });
    colors.push(surfaceIn(badge.slice(0, -1), "none"), lightest);
  }
  colors.sort((a, b) => luminance(a) - luminance(b));

  return {
    surfaces: [
      { name: "darkest glass", color: colors[0] },
      { name: "lightest glass", color: colors[colors.length - 1] },
    ],
    pictured,
  };
}

/** What each color comes to on the open page. One that no class uses isn't in the stylesheet, and is left out. */
export async function colorsOf(page: Page, tokens: readonly string[]): Promise<Map<string, Color>> {
  const texts = await page.evaluate((names) => {
    const root = getComputedStyle(document.documentElement);
    const probe = document.createElement("span");
    document.body.append(probe);
    const found = names
      .filter((name) => root.getPropertyValue(`--${name}`).trim() !== "")
      .map((name): [string, string] => {
        probe.style.color = `var(--${name})`;
        return [name, getComputedStyle(probe).color];
      });
    probe.remove();
    return found;
  }, tokens);
  return new Map(texts.map(([name, text]) => [name, parseColor(text)]));
}
