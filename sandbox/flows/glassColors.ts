import type { Surface } from "../colorTokens.ts";
import { type Color, luminance, parseColor } from "../contrast.ts";
import { firstPixel } from "../pixel.ts";
import type { Page } from "./test.ts";

/**
 * The app's glass, drawn on top of the open page with the app's own classes and
 * read back from a picture. Its glow makes a card lighter at the top than in the
 * middle, so the fill colors alone would give a surface nobody sees.
 */

/** Where each panel starts, and where its content does, as in a card with `p-6`. */
const PANELS = [
  { classes: "bg-card shadow-glass", left: 40 },
  { classes: "bg-popover shadow-modal", left: 560 },
] as const;
const TOP = 40;
const PADDING = 24;

async function drawGlass(page: Page): Promise<void> {
  await page.evaluate(
    ({ panels, top, padding }) => {
      const box = (parent: Element, classes: string, style: Record<string, string>) => {
        const element = document.createElement("div");
        element.className = classes;
        Object.assign(element.style, { position: "absolute", ...style });
        parent.append(element);
        return element;
      };
      const canvas = box(document.body, "bg-background", { position: "fixed", inset: "0", zIndex: "2147483647" });
      for (const { classes, left } of panels) {
        const panel = box(canvas, classes, { left: `${left}px`, top: `${top}px`, width: "480px", height: "400px" });
        // A badge, or a button under the mouse: the lightest thing text stands on.
        box(panel, "bg-accent", { left: `${padding}px`, top: `${padding}px`, width: "100px", height: "22px" });
      }
    },
    { panels: PANELS, top: TOP, padding: PADDING },
  );
}

async function colorAt(page: Page, x: number, y: number): Promise<Color> {
  return firstPixel(await page.screenshot({ clip: { x, y, width: 1, height: 1 }, scale: "css" }));
}

export type Glass = { canvas: Color; darkest: Surface; lightest: Surface };

/** Covers the open page, so it comes last in a test. */
export async function renderedGlass(page: Page): Promise<Glass> {
  await drawGlass(page);
  const colors: Color[] = [];
  for (const { left } of PANELS) {
    // On the badge, beside it where a heading goes, and in the middle of the panel.
    colors.push(await colorAt(page, left + PADDING + 8, TOP + PADDING + 4));
    colors.push(await colorAt(page, left + 240, TOP + PADDING + 4));
    colors.push(await colorAt(page, left + 240, TOP + 200));
  }
  colors.sort((a, b) => luminance(a) - luminance(b));

  return {
    canvas: await colorAt(page, 10, 10),
    darkest: { name: "darkest glass", color: colors[0] },
    lightest: { name: "lightest glass", color: colors[colors.length - 1] },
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
