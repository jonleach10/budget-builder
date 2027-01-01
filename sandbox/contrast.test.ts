import { describe, expect, it } from "vitest";
import { contrastRatio, luminance, parseColor } from "./contrast.ts";

const BLACK = parseColor("rgb(0, 0, 0)");
const WHITE = parseColor("rgb(255, 255, 255)");
/** The app's near-black background, #05060f. */
const CANVAS = parseColor("rgb(5, 6, 15)");

describe("parseColor", () => {
  it("reads solid and see-through colors", () => {
    expect(CANVAS).toEqual({ red: 5, green: 6, blue: 15, alpha: 1 });
    expect(parseColor("rgba(186, 215, 247, 0.12)")).toEqual({ red: 186, green: 215, blue: 247, alpha: 0.12 });
  });

  // The published OKLab values of pure red and pure blue.
  it("reads the form a color with an opacity of its own comes in", () => {
    expect(parseColor("oklab(0.627955 0.224863 0.125846 / 0.25)")).toEqual({ red: 255, green: 0, blue: 0, alpha: 0.25 });
    expect(parseColor("oklab(0.452014 -0.032457 -0.311528)")).toEqual({ red: 0, green: 0, blue: 255, alpha: 1 });
    expect(parseColor("color(srgb 1 0.2 0 / 0.5)")).toEqual({ red: 255, green: 51, blue: 0, alpha: 0.5 });
  });

  it.each(["", "#05060f", "lab(50 0 0)", "color(display-p3 1 1 1)"])("refuses %j, rather than guess", (text) => {
    expect(() => parseColor(text)).toThrow("Can't read the color");
  });
});

describe("luminance", () => {
  it("goes from 0 for black to 1 for white", () => {
    expect(luminance(BLACK)).toBe(0);
    expect(luminance(WHITE)).toBeCloseTo(1, 10);
  });

  it("refuses a see-through color", () => {
    expect(() => luminance(parseColor("rgba(0, 0, 0, 0.5)"))).toThrow();
  });
});

describe("contrastRatio", () => {
  it("is 21 for black and white, either way round, and 1 for a color on itself", () => {
    expect(contrastRatio(BLACK, WHITE)).toBeCloseTo(21, 10);
    expect(contrastRatio(WHITE, BLACK)).toBeCloseTo(21, 10);
    expect(contrastRatio(CANVAS, CANVAS)).toBe(1);
  });

  /**
   * Worked out by hand: the border color, rgba(186, 215, 247, 0.12), on #05060f.
   *
   * Mixed: red   186 × 0.12 +  5 × 0.88 = 26.72, so 27
   *        green 215 × 0.12 +  6 × 0.88 = 31.08, so 31
   *        blue  247 × 0.12 + 15 × 0.88 = 42.84, so 43
   *
   * The border: red   ((27/255 + 0.055) / 1.055) ^ 2.4 = 0.010960
   *             green ((31/255 + 0.055) / 1.055) ^ 2.4 = 0.013702
   *             blue  ((43/255 + 0.055) / 1.055) ^ 2.4 = 0.024158
   *   0.2126 × 0.010960 + 0.7152 × 0.013702 + 0.0722 × 0.024158 = 0.013874
   *
   * The canvas: red    5/255 / 12.92 = 0.001518
   *             green  6/255 / 12.92 = 0.001821
   *             blue ((15/255 + 0.055) / 1.055) ^ 2.4 = 0.004777
   *   0.2126 × 0.001518 + 0.7152 × 0.001821 + 0.0722 × 0.004777 = 0.001970
   *
   * (0.013874 + 0.05) / (0.001970 + 0.05) = 1.229
   */
  it("matches a see-through border on the canvas, worked out by hand", () => {
    expect(contrastRatio(parseColor("rgba(186, 215, 247, 0.12)"), CANVAS)).toBeCloseTo(1.229, 3);
  });

  it("mixes a see-through color with the surface it's on, not with black", () => {
    const half = parseColor("rgba(0, 0, 0, 0.5)");
    expect(contrastRatio(half, WHITE)).toBeCloseTo(contrastRatio(parseColor("rgb(128, 128, 128)"), WHITE), 10);
    expect(contrastRatio(half, BLACK)).toBe(1);
  });
});
