import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";
import { describe, expect, it } from "vitest";
import { IntentLink, prefetchFor } from "./intent-link";

/** Every .tsx file under `dir`. */
function tsxUnder(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return tsxUnder(path);
    return entry.name.endsWith(".tsx") ? [path] : [];
  });
}

/** Each `<Link>` from next/link in a file that leaves `prefetch` to Next, as "file:line". */
function linksLeftToNext(path: string): string[] {
  const source = ts.createSourceFile(
    path,
    readFileSync(path, "utf8"),
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TSX,
  );
  const names = new Set<string>();
  for (const statement of source.statements) {
    if (
      ts.isImportDeclaration(statement) &&
      ts.isStringLiteral(statement.moduleSpecifier) &&
      statement.moduleSpecifier.text === "next/link" &&
      statement.importClause?.name
    ) {
      names.add(statement.importClause.name.text);
    }
  }

  const found: string[] = [];
  const visit = (node: ts.Node) => {
    if (
      (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) &&
      names.has(node.tagName.getText(source))
    ) {
      const setsPrefetch = node.attributes.properties.some(
        (attribute) => ts.isJsxAttribute(attribute) && attribute.name.getText(source) === "prefetch",
      );
      if (!setsPrefetch) {
        const { line } = source.getLineAndCharacterOfPosition(node.getStart(source));
        found.push(`${path}:${line + 1}`);
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}

describe("every in-app link", () => {
  it("says what it fetches ahead, so none is left to Next's fetch on load", () => {
    // Next's default fetches each link's route shape as it comes into view: a
    // request through the proxy's session check that brings no data. Use an
    // IntentLink, or set prefetch where a link shows its page in place.
    const files = ["app", "components", "features"].flatMap(tsxUnder);

    expect(files.length).toBeGreaterThan(0);
    expect(files.flatMap(linksLeftToNext)).toEqual([]);
  });
});

describe("prefetchFor", () => {
  it("fetches nothing until the owner reaches for the link", () => {
    // Screens have no loading shell, so Next's default (null) would fetch only
    // the route's shape, a request through the proxy for every link in view.
    expect(prefetchFor(false, true)).toBe(false);
  });

  it("then fetches the whole page, data included, so the click is instant", () => {
    expect(prefetchFor(true, true)).toBe(true);
  });

  it("never does where that's off, as in the demo", () => {
    expect(prefetchFor(true, false)).toBe(false);
  });
});

describe("IntentLink", () => {
  it("is a plain link to its address", () => {
    const html = renderToStaticMarkup(
      createElement(
        IntentLink,
        { href: "/?month=2026-11&view=us", "aria-label": "Previous month" },
        "Previous",
      ),
    );

    expect(html).toBe(
      '<a aria-label="Previous month" href="/?month=2026-11&amp;view=us">Previous</a>',
    );
  });
});
