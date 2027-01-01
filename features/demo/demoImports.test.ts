import { readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { behind } from "@/lib/__fixtures__/importGraph";

/**
 * The demo is public and stands alone, so nothing of the real app's server side may come
 * along. This follows every import from its pages. `demo.spec.ts` searches the built files.
 */

/** Packages that run on a server, reach a database or send a report. */
const NOT_IN_THE_DEMO = /^(node:.*|next\/(headers|server|cache)|server-only|@supabase\/.*|@sentry\/.*)$/;

const pages = readdirSync("demo/app", { recursive: true, encoding: "utf8" })
  .filter((file) => file.endsWith(".tsx"))
  .map((file) => join("demo/app", file));

const serverSide = (start: string) => {
  const { files, packages, serverActions } = behind(start);
  return [
    ...serverActions,
    ...[...packages].filter((name) => NOT_IN_THE_DEMO.test(name)),
    ...[...files].filter((file) => /^(app\/.*\.tsx?|features\/auth\/requireSession\.ts|proxy\.ts)$/.test(file)),
  ];
};

describe("the demo's pages", () => {
  it("are found", () => {
    expect(pages).toEqual(expect.arrayContaining(["demo/app/layout.tsx", "demo/app/page.tsx"]));
  });

  it.each(pages)("bring nothing of the app's server side along: %s", (page) => {
    expect(serverSide(page)).toEqual([]);
  });

  it("would be found out if they did", () => {
    expect(serverSide("app/(app)/page.tsx")).toEqual(
      expect.arrayContaining(["@supabase/ssr", "next/headers", "features/auth/requireSession.ts"]),
    );
  });
});
