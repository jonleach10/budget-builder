import { describe, expect, it } from "vitest";
import { flowArgs, playwrightTestArgs } from "./flowArgs.ts";
import { isSeedInput, seedFilesFrom, seedInputs, seedKey } from "./snapshot.ts";

const INPUTS = [
  { path: "features/import/importStatements.ts", content: "export const a = 1;" },
  { path: "supabase/migrations/1_first.sql", content: "create table t ();" },
];

describe("seedKey", () => {
  it("is the same for the same day and files", () => {
    expect(seedKey("2026-12-15", INPUTS)).toBe(seedKey("2026-12-15", [...INPUTS]));
  });

  it("changes with the day, since the seed's months run up to it", () => {
    expect(seedKey("2026-12-16", INPUTS)).not.toBe(seedKey("2026-12-15", INPUTS));
  });

  it("changes with any file's content or name", () => {
    const key = seedKey("2026-12-15", INPUTS);
    expect(seedKey("2026-12-15", [INPUTS[0], { ...INPUTS[1], content: "create table u ();" }])).not.toBe(key);
    expect(seedKey("2026-12-15", [INPUTS[0], { ...INPUTS[1], path: "supabase/migrations/2_first.sql" }])).not.toBe(key);
    expect(seedKey("2026-12-15", INPUTS.slice(1))).not.toBe(key);
  });
});

describe("isSeedInput", () => {
  it("keeps what the seeded rows come from", () => {
    for (const path of [
      "features/import/importStatements.ts",
      "lib/readAllRows.ts",
      "supabase/migrations/20261031120000_first_schema.sql",
      "sandbox/seed.setup.ts",
      "sandbox/generate.ts",
      "sandbox/supabase/config.toml",
      "package-lock.json",
    ]) {
      expect(isSeedInput(path), path).toBe(true);
    }
  });

  it("leaves out tests, flows, notes and the seed's own outputs", () => {
    for (const path of [
      "features/import/importStatements.test.ts",
      "sandbox/flows/budget.spec.ts",
      "sandbox/flows/flow-list.md",
      "sandbox/.owner-totp",
      "sandbox/.session.json",
      "sandbox/.results/run/trace.zip",
      "features/x/node_modules/y.js",
    ]) {
      expect(isSeedInput(path), path).toBe(false);
    }
  });

  // A flow test added to the list would otherwise mean a full seed on the next run.
  it.each(["sandbox/shards.ts", "sandbox/shardCli.ts"])("leaves out %s, which only says which flows run", (path) => {
    expect(isSeedInput(path)).toBe(false);
  });
});

describe("seedInputs", () => {
  it("reads this worktree's seed code and migrations, once each", () => {
    const paths = seedInputs().map(({ path }) => path);
    expect(paths).toContain("sandbox/seed.setup.ts");
    expect(paths).toContain("supabase/migrations/20261031120000_first_schema.sql");
    expect(paths.filter((path) => path.endsWith("20261031120000_first_schema.sql"))).toHaveLength(1);
    expect(paths.some((path) => path.startsWith("sandbox/flows/"))).toBe(false);
    expect(paths.filter((path) => path.startsWith("sandbox/shard"))).toEqual([]);
    expect(paths).toEqual([...paths].sort());
  });
});

describe("seedFilesFrom", () => {
  it("reads the TOTP secrets a restore writes, and nothing else", () => {
    const output = [
      "sandbox/.owner-totp\tABCDEF234567",
      "sandbox/.us-only-owner-totp\tZYXW765432",
      "../../etc/elsewhere\tnope",
      "",
    ].join("\n");

    expect(seedFilesFrom(output)).toEqual([
      { path: "sandbox/.owner-totp", content: "ABCDEF234567" },
      { path: "sandbox/.us-only-owner-totp", content: "ZYXW765432" },
    ]);
  });
});

describe("flowArgs", () => {
  it("runs every flow from the copy by default", () => {
    expect(flowArgs([])).toEqual({ reseed: false, reports: false, specs: [] });
    expect(flowArgs(["--prod"])).toEqual({ reseed: false, reports: false, specs: [] });
  });

  it("takes spec files by name, and --reseed", () => {
    expect(flowArgs(["--prod", "budget.spec.ts", "--reseed", "flows/review"])).toEqual({
      reseed: true,
      reports: false,
      specs: ["budget.spec.ts", "flows/review"],
    });
  });

  it("refuses a flag it doesn't know, rather than run every flow in the wrong mode", () => {
    expect(() => flowArgs(["--prd"])).toThrow(/--prd/);
    expect(() => flowArgs(["-g", "x"])).toThrow(/-g/);
  });
});

describe("playwrightTestArgs", () => {
  it("names the project alone, since --project takes every name after it", () => {
    expect(playwrightTestArgs("flows", [])).toEqual([
      "playwright",
      "test",
      "--config",
      "sandbox/playwright.config.ts",
      "--project",
      "flows",
    ]);
  });

  it("puts spec files before --project, so Playwright reads them as files", () => {
    const args = playwrightTestArgs("flows", ["budget.spec.ts", "flows/review"]);
    expect(args.slice(0, 4)).toEqual(["playwright", "test", "budget.spec.ts", "flows/review"]);
    expect(args.slice(-2)).toEqual(["--project", "flows"]);
  });
});
