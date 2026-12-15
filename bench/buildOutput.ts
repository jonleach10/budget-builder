import type { BuildRoute } from "./result.ts";

/**
 * The route table `next build` prints, such as:
 *   ├ ƒ /budget          1.2 kB   130 kB
 * Next 16 prints the routes and their kind and leaves the sizes out, so a size
 * is kept only when the line has one. The benchmark's own per-route JS bytes,
 * from the browser, stand in for First Load JS.
 */

const KINDS: Record<string, string> = {
  "○": "static",
  "●": "prerendered with data",
  "◐": "partial prerender",
  ƒ: "dynamic",
  λ: "dynamic",
};

const ROUTE_LINE = /^\s*[┌├└│]\s+(\S)\s+(\/\S*)(?:\s+([\d.]+\s*[kMG]?B))?(?:\s+([\d.]+\s*[kMG]?B))?\s*$/;

export function parseBuildRoutes(output: string): BuildRoute[] {
  const routes: BuildRoute[] = [];
  for (const line of output.split("\n")) {
    const match = ROUTE_LINE.exec(line);
    if (match === null) continue;
    const [, symbol, route, size, firstLoadJs] = match;
    routes.push({
      route,
      kind: KINDS[symbol] ?? symbol,
      ...(size === undefined ? {} : { size }),
      ...(firstLoadJs === undefined ? {} : { firstLoadJs }),
    });
  }
  return routes;
}
