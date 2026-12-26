import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, rmSync } from "node:fs";
import type { JSONReport } from "@playwright/test/reporter";
import { filesIn, problemsIn, specsIn } from "./shards.ts";

/**
 * Runs one shard of the flows through sandbox:flows, then checks Playwright's
 * report against the list in shards.ts. GitHub's jobs run this, against a
 * sandbox that's already up and serving, in production mode with --reports. It
 * works on a Mac too.
 */

const REPORT = "sandbox/.results/report.json";

function main(): void {
  const [shard = "", mode] = process.argv.slice(2);
  // No default, so a job can't check the wrong build.
  if (mode !== "development" && mode !== "production") {
    throw new Error("Give a shard, then development or production.");
  }

  const files = filesIn(shard);
  const flags = mode === "production" ? ["--prod", "--reports"] : [];
  // An earlier run's report must never stand in for this one's.
  rmSync(REPORT, { force: true });
  const flows = spawnSync(process.execPath, ["sandbox/cli.ts", "flows", ...flags, ...specsIn(files)], {
    stdio: "inherit",
    env: { ...process.env, SANDBOX_REPORT: "yes" },
  });

  if (!existsSync(REPORT)) throw new Error("The flows left no report, so none of them count.");
  const problems = problemsIn(JSON.parse(readFileSync(REPORT, "utf8")) as JSONReport, files, mode);
  if (problems.length > 0) throw new Error(problems.join("\n"));
  if (flows.status !== 0) throw new Error("The flows failed.");

  console.log(`Every flow the ${shard} shard has to run passed, in ${mode} mode.`);
}

try {
  main();
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
}
