/**
 * How far a color stands out from what's behind it, by WCAG 2.2's formulas for
 * relative luminance and contrast ratio. A see-through color is mixed with the
 * surface first, and rounded to whole steps, as the screen shows it.
 */

/** Red, green and blue from 0 to 255, and alpha from 0 to 1. */
export type Color = { red: number; green: number; blue: number; alpha: number };

const NUMBER = String.raw`(-?[\d.]+(?:e-?\d+)?)`;
const RGB = new RegExp(`^rgba?\\(${NUMBER}, ${NUMBER}, ${NUMBER}(?:, ${NUMBER})?\\)$`);
/** What a color with an opacity of its own, such as `ring-ember-glow/25`, comes to. */
const OKLAB = new RegExp(`^oklab\\(${NUMBER} ${NUMBER} ${NUMBER}(?: / ${NUMBER})?\\)$`);
const SRGB = new RegExp(`^color\\(srgb ${NUMBER} ${NUMBER} ${NUMBER}(?: / ${NUMBER})?\\)$`);

/** A share from 0 to 1, as one of the screen's 256 steps. */
const toStep = (share: number) => Math.round(Math.min(Math.max(share, 0), 1) * 255);

/** From the OKLab color space to sRGB, with the numbers its author published. */
function stepsFromOklab([lightness, a, b]: readonly number[]): number[] {
  const l = (lightness + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (lightness - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (lightness - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ].map((light) => toStep(light <= 0.0031308 ? light * 12.92 : 1.055 * light ** (1 / 2.4) - 0.055));
}

/** Each form a computed color comes in, and how its three numbers become steps of 255. */
const FORMS: readonly (readonly [RegExp, (parts: readonly number[]) => readonly number[]])[] = [
  [RGB, (parts) => parts],
  [SRGB, (parts) => parts.map(toStep)],
  [OKLAB, stepsFromOklab],
];

/** Reads a color as the browser's computed styles give it. Throws for any other form. */
export function parseColor(text: string): Color {
  for (const [form, toSteps] of FORMS) {
    const match = form.exec(text);
    if (match === null) continue;
    const [red, green, blue] = toSteps(match.slice(1, 4).map(Number));
    return { red, green, blue, alpha: match[4] === undefined ? 1 : Number(match[4]) };
  }
  throw new Error(`Can't read the color "${text}". Only rgb(), oklab() and color(srgb) are known.`);
}

/** What a color comes to on a surface. */
export function over({ alpha, ...color }: Color, surface: Color): Color {
  const mix = (top: number, under: number) => Math.round(top * alpha + under * (1 - alpha));
  return {
    red: mix(color.red, surface.red),
    green: mix(color.green, surface.green),
    blue: mix(color.blue, surface.blue),
    alpha: 1,
  };
}

/** From 0 for black to 1 for white. The color has to be solid. */
export function luminance({ red, green, blue, alpha }: Color): number {
  if (alpha !== 1) throw new Error("A see-through color has no brightness of its own.");
  const [r, g, b] = [red, green, blue].map((step) => {
    const share = step / 255;
    return share <= 0.04045 ? share / 12.92 : ((share + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** From 1, the same color, to 21, black on white. Not rounded, because 4.49 doesn't meet 4.5. */
export function contrastRatio(color: Color, surface: Color): number {
  const [darker, lighter] = [luminance(over(color, surface)), luminance(surface)].sort((a, b) => a - b);
  return (lighter + 0.05) / (darker + 0.05);
}
