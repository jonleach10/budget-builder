import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";

/** The screens that take their actions as an input. Their pages pass the server's. */
const SCREENS = [
  "features/budget/ScreenViews.tsx",
  "features/import/ImportScreen.tsx",
  "features/review/ReviewScreen.tsx",
  "features/rules/RulesScreen.tsx",
  "features/settings/SettingsScreen.tsx",
  "features/transactions/TransactionsScreen.tsx",
];

/** The repo's own file an import names, or null for a package. */
function fileOf(name: string, from: string): string | null {
  if (!/^(@|\.\.?)\//.test(name)) return null;
  const path = name.startsWith("@/") ? name.slice(2) : join(dirname(from), name);
  const file = [path, `${path}.ts`, `${path}.tsx`].find((option) => /\.\w+$/.test(option) && existsSync(option));
  if (file === undefined) throw new Error(`${from} imports ${name}, which isn't there`);
  return file;
}

/** What a file brings along when it runs. A type's import is gone by then. */
function importsOf(file: string): string[] {
  const source = ts.createSourceFile(file, readFileSync(file, "utf8"), ts.ScriptTarget.Latest);
  return source.statements
    .filter((statement) => ts.isImportDeclaration(statement) || ts.isExportDeclaration(statement))
    .filter((statement) =>
      ts.isImportDeclaration(statement)
        ? statement.importClause?.phaseModifier !== ts.SyntaxKind.TypeKeyword
        : !statement.isTypeOnly,
    )
    .flatMap(({ moduleSpecifier }) =>
      moduleSpecifier !== undefined && ts.isStringLiteral(moduleSpecifier) ? [moduleSpecifier.text] : [],
    )
    .map((name) => fileOf(name, file))
    .filter((found) => found !== null);
}

/** Every file a screen brings along, its own included. */
function filesBehind(screen: string): Set<string> {
  const files = new Set([screen]);
  for (const file of files) for (const found of importsOf(file)) files.add(found);
  return files;
}

const serverActions = (files: Iterable<string>) =>
  [...files].filter((file) => /^\s*["']use server["']/.test(readFileSync(file, "utf8")));

describe("a screen that takes its actions as an input", () => {
  it.each(SCREENS)("brings no server action along: %s", (screen) => {
    const files = filesBehind(screen);
    expect(files.size).toBeGreaterThan(10);
    expect(serverActions(files)).toEqual([]);
  });

  it("would be found out if it did", () => {
    expect(serverActions(filesBehind("app/(app)/budget/page.tsx"))).toEqual(["features/budget/actions.ts"]);
  });
});
