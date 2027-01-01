/**
 * How far a color stands out from what's behind it, by WCAG 2.2's formulas for
 * relative luminance and contrast ratio. A see-through color is mixed with the
 * surface first, and rounded to whole steps, as the screen shows it.
 */

/** Red, green and blue from 0 to 255, and alpha from 0 to 1. */
export type Color = { red: number; green: number; blue: number; alpha: number };

const RGB = /^rgba?\((\d+), (\d+), (\d+)(?:, ([\d.]+))?\)$/;

/** Reads a color as the browser's computed styles give it. Throws for any other form. */
export function parseColor(text: string): Color {
  const match = RGB.exec(text);
  if (match === null) throw new Error(`Can't read the color "${text}". Only rgb() and rgba() are known.`);
  const [red, green, blue] = match.slice(1, 4).map(Number);
  return { red, green, blue, alpha: match[4] === undefined ? 1 : Number(match[4]) };
}

function mixedWith(surface: Color, { alpha, ...color }: Color): Color {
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
  const [darker, lighter] = [luminance(mixedWith(surface, color)), luminance(surface)].sort((a, b) => a - b);
  return (lighter + 0.05) / (darker + 0.05);
}
