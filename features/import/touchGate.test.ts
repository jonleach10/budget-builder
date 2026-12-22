import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { compile } from "tailwindcss";
import { describe, expect, it } from "vitest";
import { HIDDEN_ON_TOUCH, SHOWN_ON_TOUCH } from "./touchGate";

const TAILWIND = join(process.cwd(), "node_modules/tailwindcss");

/**
 * The CSS Tailwind writes for these classes alone, with the default theme the
 * app imports, so a width class such as md:hidden writes its media query too.
 */
async function cssFor(classes: string): Promise<string> {
  const compiler = await compile(
    '@import "tailwindcss/theme.css" theme(reference);\n@tailwind utilities;',
    {
      base: TAILWIND,
      loadStylesheet: async (id) => {
        const path = join(TAILWIND, id.replace(/^tailwindcss\//, ""));
        return { path, base: dirname(path), content: readFileSync(path, "utf8") };
      },
    },
  );
  return compiler.build(classes.split(" "));
}

describe("cssFor", () => {
  it("writes a width class's media query, so the width checks below can fail", async () => {
    expect(await cssFor("hidden md:block")).toMatch(/@media \(width >= 48rem\)/);
  });
});

/** The rule a selector gets inside a pointer media query, if it has one. */
function inCoarse(css: string): string {
  const start = css.indexOf("@media (pointer: coarse)");
  return start === -1 ? "" : css.slice(start);
}

describe("SHOWN_ON_TOUCH", () => {
  it("hides the phone message unless the main pointer is coarse", async () => {
    const css = await cssFor(SHOWN_ON_TOUCH);

    expect(css).toMatch(/\.hidden\s*\{\s*display:\s*none;?\s*\}/);
    expect(inCoarse(css)).toMatch(/display:\s*flex/);
  });

  it("puts the touch rule after the hidden one, so a phone shows the message", async () => {
    const css = await cssFor(SHOWN_ON_TOUCH);

    expect(css.indexOf(".hidden")).toBeGreaterThan(-1);
    expect(css.indexOf("@media (pointer: coarse)")).toBeGreaterThan(css.indexOf(".hidden"));
  });

  it("never asks the window's width", async () => {
    expect(await cssFor(SHOWN_ON_TOUCH)).not.toMatch(/width/);
  });
});

describe("HIDDEN_ON_TOUCH", () => {
  it("shows the import form unless the main pointer is coarse", async () => {
    const css = await cssFor(HIDDEN_ON_TOUCH);

    expect(inCoarse(css)).toMatch(/display:\s*none/);
    // Outside the touch rule, nothing hides the form.
    expect(css.slice(0, css.indexOf("@media (pointer: coarse)"))).not.toMatch(/display/);
  });

  it("never asks the window's width", async () => {
    expect(await cssFor(HIDDEN_ON_TOUCH)).not.toMatch(/width/);
  });
});
