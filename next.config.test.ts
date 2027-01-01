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

  it("keeps Accounts like any screen, since no link in the app goes to its bare address", () => {
    // The bare /accounts follows the last-account cookie, so a kept copy of it
    // could be an account picked before. Links name the account instead, through
    // accountsHref, which gives the bare address only while none is remembered.
    const page = readFileSync("app/(app)/accounts/page.tsx", "utf8");
    expect(page).not.toContain("unstable_dynamicStaleTime");

    const bare = ["app", "components", "features", "hooks", "lib"]
      .flatMap((dir) => filesUnder(dir, (name) => name.endsWith(".tsx")))
      .filter((path) => /["'`]\/accounts["'`]/.test(readFileSync(path, "utf8")));
    expect(bare).toEqual([]);
  });

  it("only Accounts reads a cookie of its own on an app screen", () => {
    // A page that reads a cookie or header can't be cached by address alone.
    // Accounts reads one only for its bare address, which no link uses (above).
    const readers = filesUnder("app/(app)", (name) => name === "page.tsx").filter(
      (path) => /\b(cookies|headers)\(\)/.test(readFileSync(path, "utf8")),
    );
    expect(readers).toEqual([join("app", "(app)", "accounts", "page.tsx")]);
  });

  it("has every server action file clear that cache, by revalidatePath or the shared list of screens", () => {
    // The call, because an import alone clears nothing.
    expect(readFileSync("lib/refreshScreens.ts", "utf8")).toMatch(/revalidatePath\(/);

    const actionFiles = filesUnder("features", (name) => name.endsWith(".ts")).filter(
      (path) => readFileSync(path, "utf8").startsWith('"use server";'),
    );

    expect(actionFiles.length).toBeGreaterThan(0);
    for (const path of actionFiles) {
      expect(readFileSync(path, "utf8"), path).toMatch(/\b(revalidatePath|refreshRowScreens)\(/);
    }
  });
});
