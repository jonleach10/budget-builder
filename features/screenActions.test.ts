import { existsSync, readdirSync, readFileSync } from "node:fs";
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

const parse = (text: string) => ts.createSourceFile("file.tsx", text, ts.ScriptTarget.Latest);

/** The names a file imports when it runs, `import()` included. A type's import is gone by then. */
function namesIn(source: ts.SourceFile): string[] {
  const names: string[] = [];
  const add = (name: ts.Node | undefined) => {
    if (name !== undefined && ts.isStringLiteral(name)) names.push(name.text);
  };
  const visit = (node: ts.Node): void => {
    if (ts.isImportDeclaration(node)) {
      if (node.importClause?.phaseModifier !== ts.SyntaxKind.TypeKeyword) add(node.moduleSpecifier);
    } else if (ts.isExportDeclaration(node)) {
      if (!node.isTypeOnly) add(node.moduleSpecifier);
    } else if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword) {
      add(node.arguments[0]);
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return names;
}

/** Whether the file's first statement says so, after any comment. */
function isServerActions(source: ts.SourceFile): boolean {
  const first = source.statements.at(0);
  return (
    first !== undefined &&
    ts.isExpressionStatement(first) &&
    ts.isStringLiteral(first.expression) &&
    first.expression.text === "use server"
  );
}

/** The repo's own file an import names, or null for a package. */
function fileOf(name: string, from: string): string | null {
  if (!/^(@|\.\.?)\//.test(name)) return null;
  const path = name.startsWith("@/") ? name.slice(2) : join(dirname(from), name);
  const file = [path, `${path}.ts`, `${path}.tsx`, `${path}/index.ts`].find((option) => /\.\w+$/.test(option) && existsSync(option));
  if (file === undefined) throw new Error(`${from} imports ${name}, which isn't there`);
  return file;
}

/** Every file a screen or page brings along, its own included, and which of them are server actions. */
function behind(start: string): { files: Set<string>; serverActions: string[] } {
  const files = new Set([start]);
  const serverActions: string[] = [];
  for (const file of files) {
    if (!/\.tsx?$/.test(file)) continue;
    const source = parse(readFileSync(file, "utf8"));
    if (isServerActions(source)) serverActions.push(file);
    for (const name of namesIn(source)) {
      const found = fileOf(name, file);
      if (found !== null) files.add(found);
    }
  }
  return { files, serverActions };
}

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
