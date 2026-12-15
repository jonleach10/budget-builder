import { readFileSync, writeFileSync } from "node:fs";
import { renderComparison } from "./compare.ts";
import type { BenchResult } from "./result.ts";

/**
 * npm run bench:compare -- <before.json> <after.json> [--out <file.md>]
 * Prints a Markdown table comparing two results, and writes it too with --out.
 */

function readResult(path: string): BenchResult {
  const result = JSON.parse(readFileSync(path, "utf8")) as BenchResult;
  if (result.schema !== 1) throw new Error(`${path} isn't a benchmark result.`);
  return result;
}

function main(): void {
  const args = process.argv.slice(2);
  const outIndex = args.indexOf("--out");
  const out = outIndex === -1 ? null : args[outIndex + 1];
  const files = args.filter((_, index) => outIndex === -1 || (index !== outIndex && index !== outIndex + 1));

  if (files.length !== 2 || out === undefined) {
    throw new Error("Use: npm run bench:compare -- <before.json> <after.json> [--out <file.md>]");
  }

  const markdown = renderComparison(readResult(files[0]), readResult(files[1]));
  if (out !== null) writeFileSync(out, markdown);
  process.stdout.write(markdown);
}

try {
  main();
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
}
