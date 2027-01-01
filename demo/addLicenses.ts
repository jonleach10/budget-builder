import { readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { licensesText } from "./licenses.ts";

/** A step of `npm run demo:build`: the licenses of what the build holds go with it. Run from the repo's folder. */

const pages = readdirSync("demo/app", { recursive: true, encoding: "utf8" })
  .filter((file) => /\.tsx?$/.test(file))
  .map((file) => join("demo/app", file));

writeFileSync(join("demo/out", "licenses.txt"), licensesText(pages));
