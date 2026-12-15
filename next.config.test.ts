import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/** Every file under `dir` whose name passes `keep`, skipping build and package folders. */
function filesUnder(dir: string, keep: (name: string) => boolean): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return filesUnder(path, keep);
    return keep(entry.name) ? [path] : [];
  });
}

describe("the browser's cache of screens", () => {
  it("keeps a visited screen, or one fetched ahead, for 60 seconds", () => {
    // Read as text: the config is plain JavaScript, with no types to import.
    const config = readFileSync("next.config.mjs", "utf8").replace(/\/\/.*$/gm, "");
    expect(config).toMatch(/staleTimes:\s*{\s*dynamic:\s*60,\s*static:\s*60,\s*}/);
  });

  it("gives no app screen a loading.tsx, whose fallback holds the screen back 300 ms", () => {
    // React reveals a Suspense boundary's content no sooner than 300 ms after
    // its fallback showed, on a click and on a full load alike.
    expect(filesUnder("app", (name) => /^loading\.(tsx|ts|jsx|js)$/.test(name))).toEqual([]);
  });

  it("always reads Accounts fresh, since its bare address follows a cookie", () => {
    const page = readFileSync("app/(app)/accounts/page.tsx", "utf8");
    expect(page).toContain("export const unstable_dynamicStaleTime = 0;");
  });

  it("only Accounts reads a cookie of its own on an app screen", () => {
    // A page that reads a cookie or header can't be cached by address alone.
    const readers = filesUnder("app/(app)", (name) => name === "page.tsx").filter(
      (path) => /\b(cookies|headers)\(\)/.test(readFileSync(path, "utf8")),
    );
    expect(readers).toEqual([join("app", "(app)", "accounts", "page.tsx")]);
  });

  it("has every server action file call revalidatePath, which clears that cache", () => {
    const actionFiles = filesUnder("features", (name) => name.endsWith(".ts")).filter(
      (path) => readFileSync(path, "utf8").startsWith('"use server";'),
    );

    expect(actionFiles.length).toBeGreaterThan(0);
    for (const path of actionFiles) {
      expect(readFileSync(path, "utf8"), path).toMatch(/revalidatePath\(/);
    }
  });
});
