import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { faintTokens, NOT_MEASURED, TOKENS } from "./colorTokens.ts";
import { parseColor } from "./contrast.ts";

describe("the token list", () => {
  it("has every color in globals.css once, as measured or not", () => {
    const css = readFileSync("app/globals.css", "utf8");
    // Everything with a value of its own that isn't a size or a shadow, so a color counts in
    // whatever form it's written. The theme's other names only point at one.
    const written = [...css.matchAll(/^ {2}--(?!radius|text-|shadow-)([\w-]+):(?! (?:var|calc)\()/gm)].map(
      ([, name]) => name,
    );

    expect(written.length).toBeGreaterThan(30);
    expect([...TOKENS, ...NOT_MEASURED].sort()).toEqual(written.sort());
  });
});

describe("faintTokens", () => {
  const DARK = { name: "dark glass", color: parseColor("rgb(0, 0, 0)") };
  const LIGHT = { name: "light glass", color: parseColor("rgb(60, 60, 60)") };
  const faint = (token: string, color: string) =>
    faintTokens(new Map([[token, parseColor(color)]]), [DARK, LIGHT]).map(({ rule }) => rule);

  it("passes a color that stands out on both", () => {
    expect(faint("foreground", "rgb(255, 255, 255)")).toEqual([]);
  });

  it("names the surface a color is too faint on", () => {
    expect(faint("foreground", "rgb(130, 130, 130)")).toEqual(["foreground on the light glass"]);
  });

  // #757575 is 4.56 to 1 on black, and #747474 is 4.49.
  it("holds text to 4.5 and a focus ring to 3", () => {
    expect(faint("foreground", "rgb(117, 117, 117)")).not.toContain("foreground on the dark glass");
    expect(faint("foreground", "rgb(116, 116, 116)")).toContain("foreground on the dark glass");
    expect(faint("ring", "rgb(116, 116, 116)")).not.toContain("ring on the dark glass");
    // #5a5a5a is 3.04 to 1 on black, and #585858 is 2.95.
    expect(faint("ring", "rgb(90, 90, 90)")).not.toContain("ring on the dark glass");
    expect(faint("ring", "rgb(88, 88, 88)")).toContain("ring on the dark glass");
  });

  it("says the ratio and what it needs", () => {
    const [finding] = faintTokens(new Map([["ring", parseColor("rgba(255, 255, 255, 0)")]]), [DARK]);
    expect(finding.says).toBe("It's 1.00 to 1, and a focus ring needs 3 to 1.");
  });

  it("leaves out a color the page doesn't have", () => {
    expect(faintTokens(new Map(), [DARK, LIGHT])).toEqual([]);
  });
});
