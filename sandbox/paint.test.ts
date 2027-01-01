import { describe, expect, it } from "vitest";
import { parseColor } from "./contrast.ts";
import { faintEdge, isRoughlyBetween, type Paint, surfaceIn } from "./paint.ts";

const CLEAR = "rgba(0, 0, 0, 0)";
/** What Tailwind writes for each part of a shadow that isn't set. */
const UNSET = `${CLEAR} 0px 0px 0px 0px`;

const paint = (given: Partial<Paint>): Paint => ({ background: CLEAR, shadow: "none", border: "", ...given });

const PAGE = paint({ background: "rgb(5, 6, 15)" });
/** The app's card: its fill, the bright line at its top, its glow, and the dark under it. */
const CARD = paint({
  background: "rgba(186, 214, 247, 0.03)",
  shadow: `${UNSET}, rgba(199, 211, 234, 0.12) 0px 1px 1px 0px inset, rgba(199, 211, 234, 0.05) 0px 24px 48px 0px inset, rgba(6, 6, 14, 0.7) 0px 24px 32px 0px`,
});

describe("surfaceIn", () => {
  it("mixes each layer with the one under it", () => {
    // Red: 186 × 0.03 + 5 × 0.97 = 10.43. Green: 214 × 0.03 + 6 × 0.97 = 12.24. Blue: 247 × 0.03 + 15 × 0.97 = 21.96.
    expect(surfaceIn([PAGE, CARD], "none")).toEqual(parseColor("rgb(10, 12, 22)"));
  });

  it("adds the glow at full strength, and not the bright line or the dark outside", () => {
    // Red: 199 × 0.05 + 10 × 0.95 = 19.45. Green: 211 × 0.05 + 12 × 0.95 = 21.95. Blue: 234 × 0.05 + 22 × 0.95 = 32.6.
    expect(surfaceIn([PAGE, CARD], "full")).toEqual(parseColor("rgb(19, 22, 33)"));
  });

  it("starts again at a solid fill", () => {
    expect(surfaceIn([PAGE, CARD, PAGE], "full")).toEqual(parseColor("rgb(5, 6, 15)"));
  });
});

describe("faintEdge", () => {
  const line = (color: string) => `${UNSET}, ${color} 0px 0px 0px 1px inset`;
  const faint = (given: Partial<Paint>) => faintEdge("a field", [PAGE, CARD, paint(given)]).length === 1;

  it("finds a hairline drawn with a shadow, and a border", () => {
    expect(faint({ shadow: line("rgba(186, 215, 247, 0.12)") })).toBe(true);
    expect(faint({ border: "rgba(186, 215, 247, 0.12)" })).toBe(true);
  });

  it("passes either one once it stands out", () => {
    expect(faint({ shadow: line("rgb(182, 217, 252)") })).toBe(false);
    expect(faint({ border: "rgb(182, 217, 252)" })).toBe(false);
  });

  it("isn't taken in by a border that a field doesn't draw", () => {
    // The color that --input names can change, and a field with a hairline stays as it was.
    expect(faint({ border: "", shadow: line("rgba(186, 215, 247, 0.12)") })).toBe(true);
  });

  it("reads the top line where an error's ring lies over the hairline", () => {
    const hairline = "rgba(186, 215, 247, 0.12) 0px 0px 0px 1px inset";
    expect(faint({ shadow: `oklab(0.67 0.13 0.09 / 0.25) 0px 0px 0px 1px inset, ${hairline}` })).toBe(true);
    expect(faint({ shadow: `oklab(0.67 0.13 0.09) 0px 0px 0px 1px inset, ${hairline}` })).toBe(false);
  });

  it("finds a control with no edge at all", () => {
    expect(faintEdge("a field", [PAGE, paint({})])).toEqual([
      { rule: "a field", says: "Its edge is 1.00 to 1, and needs 3 to 1.", elements: [] },
    ]);
  });
});

describe("isRoughlyBetween", () => {
  const [DARK, LIGHT] = [parseColor("rgb(10, 12, 22)"), parseColor("rgb(19, 22, 33)")];

  it("allows two steps on either side, and no more", () => {
    expect(isRoughlyBetween(parseColor("rgb(8, 10, 20)"), DARK, LIGHT)).toBe(true);
    expect(isRoughlyBetween(parseColor("rgb(21, 24, 35)"), DARK, LIGHT)).toBe(true);
    expect(isRoughlyBetween(parseColor("rgb(7, 12, 22)"), DARK, LIGHT)).toBe(false);
    expect(isRoughlyBetween(parseColor("rgb(19, 22, 36)"), DARK, LIGHT)).toBe(false);
  });
});
