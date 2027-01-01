import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import ts from "typescript";

export const parse = (text: string) =>
  ts.createSourceFile("file.tsx", text, ts.ScriptTarget.Latest);

/** The names a file imports when it runs, `import()` included. A type's import is gone by then. */
export function namesIn(source: ts.SourceFile): string[] {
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
export function isServerActions(source: ts.SourceFile): boolean {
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
  const file = [path, `${path}.ts`, `${path}.tsx`, `${path}/index.ts`].find(
    (option) => /\.\w+$/.test(option) && existsSync(option),
  );
  if (file === undefined) throw new Error(`${from} imports ${name}, which isn't there`);
  return file;
}

/**
 * Everything a file brings along when it runs: the repo's own files, itself included,
 * the packages, and which of the files are server actions.
 */
export function behind(start: string) {
  const files = new Set([start]);
  const packages = new Set<string>();
  const serverActions: string[] = [];
  for (const file of files) {
    if (!/\.tsx?$/.test(file)) continue;
    const source = parse(readFileSync(file, "utf8"));
    if (isServerActions(source)) serverActions.push(file);
    for (const name of namesIn(source)) {
      const found = fileOf(name, file);
      if (found === null) packages.add(name);
      else files.add(found);
    }
  }
  return { files, packages, serverActions };
}
