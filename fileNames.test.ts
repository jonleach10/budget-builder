import { readdirSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";

const FOLDERS = ["app", "bench", "components", "features", "hooks", "lib", "sandbox", "scripts", "supabase"];

/**
 * An import names no extension, and a Mac doesn't tell capitals apart in a file's name.
 * So with a TripRows.tsx and a tripRows.ts, a Mac loads the wrong one. GitHub's machines
 * do tell them apart, and would pass.
 */
it("gives no two files a name that a Mac can't tell apart in an import", () => {
  const files = FOLDERS.flatMap((folder) =>
    readdirSync(folder, { recursive: true, encoding: "utf8" }).map((file) => join(folder, file)),
  ).filter((file) => /\.(tsx?|jsx?|mjs)$/.test(file) && !/(^|\/)\./.test(file));

  const byName = Map.groupBy(files, (file) => file.replace(/\.\w+$/, "").toLowerCase());
  expect(files.length).toBeGreaterThan(100);
  expect([...byName.values()].filter(({ length }) => length > 1)).toEqual([]);
});
