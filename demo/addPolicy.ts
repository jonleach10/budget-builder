import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { withPolicy } from "./policy.ts";

/** The last step of `npm run demo:build`: each built page gets its security policy. */

const BUILT = join(import.meta.dirname, "out");

for (const file of readdirSync(BUILT, { recursive: true, encoding: "utf8" })) {
  if (!file.endsWith(".html")) continue;
  const path = join(BUILT, file);
  writeFileSync(path, withPolicy(readFileSync(path, "utf8")));
}
