import { readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { behind, isServerActions, namesIn, parse } from "@/lib/__fixtures__/importGraph";

/** The screens that take their actions as an input. Their pages pass the server's. */
const SCREENS = [
  "features/budget/ScreenViews.tsx",
  "features/import/ImportScreen.tsx",
  "features/review/ReviewScreen.tsx",
  "features/rules/RulesScreen.tsx",
  "features/settings/SettingsScreen.tsx",
  "features/transactions/TransactionsScreen.tsx",
];

/** What builds these screens' data, and the import. They take their client as an input. */
const READERS = [
  "features/budget/readScreens.ts",
  "features/import/importStatements.ts",
  "features/review/readInbox.ts",
  "features/transactions/readTransactions.ts",
];

/** Packages that only work on a server, or that reach a database. */
const SERVER_PACKAGES = /^(next\/(headers|server|cache)|server-only|@supabase\/.*|@sentry\/.*)$/;

describe("a screen that takes its actions as an input", () => {
  it.each(SCREENS)("brings no server action along: %s", (screen) => {
    const { files, serverActions } = behind(screen);
    expect(files.size).toBeGreaterThan(10);
    expect(serverActions).toEqual([]);
  });

  it("would be found out if it did", () => {
    expect(behind("app/(app)/budget/page.tsx").serverActions).toEqual(["features/budget/actions.ts"]);
  });

  it("is read right: an import() counts, a type's import doesn't, and a comment hides nothing", () => {
    expect(
      namesIn(
        parse(`import type { A } from "./a";
          import { b } from "./b";
          export type { C } from "./c";
          export { d } from "./d";
          const load = async () => (await import("./e")).e;`),
      ),
    ).toEqual(["./b", "./d", "./e"]);
    expect(isServerActions(parse(`/* A reason. */\n"use server";\nexport const a = 1;`))).toBe(true);
    expect(isServerActions(parse(`"use client";\n// "use server"\nexport const a = 1;`))).toBe(false);
  });
});

describe("a reader that takes its client as an input", () => {
  const serverSide = (start: string) =>
    [...behind(start).packages].filter((name) => SERVER_PACKAGES.test(name)).sort();

  it.each(READERS)("needs no server and no database of its own: %s", (reader) => {
    expect(behind(reader).files.size).toBeGreaterThan(10);
    expect(serverSide(reader)).toEqual([]);
  });

  it("would be found out if it did", () => {
    expect(serverSide("features/budget/loadScreens.ts")).toEqual(
      expect.arrayContaining(["@supabase/ssr", "next/headers", "next/server"]),
    );
  });
});

// Edit Row and its dialogs fail without these, and only once one is opened.
it("gives every page with a row's dialogs the server's answers to them", () => {
  const pages = readdirSync("app", { recursive: true, encoding: "utf8" })
    .filter((file) => file.endsWith("page.tsx"))
    .map((file) => join("app", file));
  const withRows = pages.filter((page) => behind(page).files.has("features/transactions/rowEditActions.tsx"));

  expect(withRows.sort()).toEqual([
    "app/(app)/review/page.tsx",
    "app/(app)/transactions/page.tsx",
    "app/(app)/trips/[id]/page.tsx",
  ]);
  for (const page of withRows) {
    expect(behind(page).files, page).toContain("features/transactions/rowServerActions.ts");
  }
});
