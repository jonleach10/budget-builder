import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { behind } from "../lib/__fixtures__/importGraph.ts";

/** Next carries these into a page, two of them in a folder of its own. Its other packages only build. */
const IN_NEXT = [
  "@swc/helpers",
  "react-dom",
  "next/dist/compiled/process",
  "next/dist/compiled/react-server-dom-turbopack",
];

/** The app's style sheet names these, so no import does. */
const IN_STYLES = ["tailwindcss", "tailwindcss-animate", "tw-animate-css"];

/** Texts for what is in the build and brings none of its own. Each is its project's own text. */
const KEPT = join(import.meta.dirname, "licenses");
const NO_PACKAGE: readonly (readonly [name: string, file: string])[] = [
  ["Inter, Space Grotesk and JetBrains Mono (the fonts)", "fonts.txt"],
  // Next's script for older browsers is one finished file, so it names none of the three in it.
  ["core-js", "core-js.txt"],
  ["object-assign", "object-assign.txt"],
  ["whatwg-fetch", "whatwg-fetch.txt"],
  ["Node.js (a part of its url module, in Next)", "node-url.txt"],
];

const LINE = `\n\n${"-".repeat(80)}\n\n`;

/** The package an import names: `next/link` is next's, and `@radix-ui/react-slot` is a whole name. */
const packageOf = (name: string) => name.split("/", name.startsWith("@") ? 2 : 1).join("/");

function broughtBy(name: string): string[] {
  if (name === "next") return IN_NEXT;
  // Next has compiled what these need into them.
  if (name.startsWith("next/")) return [];
  const { dependencies = {} } = JSON.parse(readFileSync(join("node_modules", name, "package.json"), "utf8"));
  return Object.keys(dependencies).filter((one) => !one.startsWith("@types/"));
}

/** Every package that runs in the demo: what its own code imports, and what those bring. */
export function packagesIn(pages: readonly string[]): string[] {
  const imported = pages.flatMap((page) => [...behind(page).packages]);
  const found = new Set([...imported.map(packageOf), ...IN_STYLES]);
  // A set gives what's added while it's being read, too.
  for (const name of found) for (const other of broughtBy(name)) found.add(other);
  return [...found].sort();
}

/** The text a package comes with, or the one kept here. Without either the build stops. */
export function licenseOf(name: string): string {
  const folder = join("node_modules", name);
  const own = readdirSync(folder).find((file) => /^licen[cs]e(\.(md|txt))?$/i.test(file));
  const kept = join(KEPT, `${name}.txt`);
  if (own === undefined && !existsSync(kept)) throw new Error(`${name} has no license text. Keep one in demo/licenses.`);
  return readFileSync(own === undefined ? kept : join(folder, own), "utf8");
}

/** The file that goes with the build: each text once, under the names it covers. */
export function licensesText(pages: readonly string[]): string {
  const names = new Map<string, string[]>();
  const add = (name: string, text: string) => {
    const plain = text.replaceAll("\r\n", "\n").trim();
    names.set(plain, [...(names.get(plain) ?? []), name]);
  };
  for (const name of packagesIn(pages)) add(name.replace("next/dist/compiled/", ""), licenseOf(name));
  for (const [name, file] of NO_PACKAGE) add(name, readFileSync(join(KEPT, file), "utf8"));
  return [
    "The demo of Budget Builder includes the software and fonts below, each under its own license.",
    ...[...names].map(([text, covered]) => `${covered.join("\n")}\n\n${text}`),
  ].join(LINE) + "\n";
}
