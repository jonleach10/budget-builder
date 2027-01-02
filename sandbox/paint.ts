import type { Finding } from "./accessibility.ts";
import { type Color, contrastRatio, over, parseColor } from "./contrast.ts";

/**
 * Works out what the app's glass and a control's edge look like, from the styles
 * the browser computed. No picture decides a result: a blur isn't drawn the same on
 * every machine, and one step of brightness can be the difference from a limit.
 */

/** What one element draws itself, as the browser's computed styles give it. */
export type Paint = {
  background: string;
  shadow: string;
  /** Empty when it has none. */
  border: string;
};

type Shadow = { color: Color; blur: number; spread: number; inset: boolean };

/** A glow reaches over what's in a card. The bright hairline at its top, 1px of blur, doesn't. */
const GLOW_BLUR = 10;
/** An edge is held to the same as an icon (WCAG 2.2, 1.4.11). */
const EDGE_NEEDS = 3;
/** How far two machines may be apart in a picture, in steps of 255. */
const PICTURE_STEPS = 2;
/** Everything starts on this, and the page's own background covers it. */
const WHITE: Color = { red: 255, green: 255, blue: 255, alpha: 1 };

/** The shadows in a computed `box-shadow`, the top one first. */
function shadowsIn(text: string): Shadow[] {
  if (text === "none" || text === "") return [];
  // A comma inside a color's brackets doesn't end a shadow.
  return text.split(/,(?![^(]*\))/).map((shadow) => {
    const color = /[a-z]+\([^)]*\)/.exec(shadow)?.[0] ?? "";
    const [, , blur = 0, spread = 0] = (shadow.replace(color, "").match(/-?[\d.]+(?=px)/g) ?? []).map(Number);
    return { color: parseColor(color), blur, spread, inset: shadow.includes("inset") };
  });
}

export type Glow = "none" | "full";

/**
 * What's behind the content of the last element, from the page's outermost one
 * in. With the glow at full strength it's the lightest it can be at any distance
 * from a card's edge, and with none the darkest.
 */
export function surfaceIn(paints: readonly Paint[], glow: Glow): Color {
  return paints
    .flatMap(({ background, shadow }) => {
      const glows = shadowsIn(shadow).filter(({ inset, blur }) => inset && blur >= GLOW_BLUR);
      return [parseColor(background), ...(glow === "full" ? glows.reverse().map(({ color }) => color) : [])];
    })
    .reduce((surface, color) => over(color, surface), WHITE);
}

/** A border, or a line drawn inside the element with a shadow, which is how glass fields and pills have theirs. */
function edgeOf({ background, shadow, border }: Paint, outside: Color): Color {
  const lines = shadowsIn(shadow)
    .filter(({ inset, blur, spread }) => inset && blur === 0 && spread > 0)
    .reverse()
    .map(({ color }) => color);
  const layers = [parseColor(background), ...lines, ...(border === "" ? [] : [parseColor(border)])];
  return layers.reduce((under, color) => over(color, under), outside);
}

/** The control, last in `paints`, if its edge is too faint against what's around it. */
export function faintEdge(name: string, paints: readonly Paint[]): Finding[] {
  const around = paints.slice(0, -1);
  const ratios = (["none", "full"] as const).map((glow) => {
    const outside = surfaceIn(around, glow);
    return contrastRatio(edgeOf(paints[paints.length - 1], outside), outside);
  });
  const ratio = Math.min(...ratios);
  if (ratio >= EDGE_NEEDS) return [];
  return [{ rule: name, says: `Its edge is ${ratio.toFixed(2)} to 1, and needs ${EDGE_NEEDS} to 1.`, elements: [] }];
}

/** Whether a picture roughly shows what was worked out: no darker than one color, and no lighter than the other. */
export function isRoughlyBetween(seen: Color, darkest: Color, lightest: Color): boolean {
  return (["red", "green", "blue"] as const).every(
    (part) => seen[part] >= darkest[part] - PICTURE_STEPS && seen[part] <= lightest[part] + PICTURE_STEPS,
  );
}
