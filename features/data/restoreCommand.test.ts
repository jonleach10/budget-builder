import type { SupabaseClient } from "@supabase/supabase-js";
import { strToU8, zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { restoreCommand, type RestoreCommandDeps } from "./restoreCommand";

const ID = "abcdefghijklmnopwxyz";
const URL_SETTING = `https://${ID}.supabase.co`;
const KEY = "sb_secret_SYNTHETIC";
const USER = "00000000-0000-4000-8000-00000000000a";

const DATA_JSON = strToU8(
  JSON.stringify({
    formatVersion: 6,
    madeAt: "2026-12-24T08:15:30.000Z",
    counts: {
      accounts: 0,
      savings_balances: 0,
      categories: 1,
      trips: 0,
      trip_categories: 0,
      transactions: 0,
      reimbursement_links: 0,
      transaction_parts: 0,
      rules: 0,
      budget_amounts: 0,
      fx_rates: 0,
      settings: 1,
    },
    rows: {
      accounts: [],
      savings_balances: [],
      categories: [{ id: USER, user_id: USER, name: "SYNTHETIC CATEGORY", position: 0 }],
      trips: [],
      trip_categories: [],
      transactions: [],
      reimbursement_links: [],
      transaction_parts: [],
      rules: [],
      budget_amounts: [],
      fx_rates: [],
      settings: [
        {
          user_id: USER,
          base_currency: "USD",
          countries: null,
          backup_attempted_at: null,
          backup_succeeded_at: null,
        },
      ],
    },
  }),
);

const FILE = zipSync({ "data.json": DATA_JSON });

/** A new project with one login that keeps count of the rows it's sent. */
function emptyProject(): SupabaseClient {
  const stored: Record<string, number> = {};
  return {
    auth: { admin: { listUsers: async () => ({ data: { users: [{ id: USER }] }, error: null }) } },
    from: (table: string) => ({
      select: () => ({ limit: async () => ({ count: stored[table] ?? 0, error: null }) }),
      insert: async (rows: unknown[]) => {
        stored[table] = (stored[table] ?? 0) + rows.length;
        return { error: null };
      },
    }),
  } as unknown as SupabaseClient;
}

async function run(changes: Partial<RestoreCommandDeps> = {}) {
  const said: string[] = [];
  const connected: string[][] = [];
  const ok = await restoreCommand({
    paths: ["backup.zip"],
    env: { RESTORE_PROJECT_URL: URL_SETTING, RESTORE_SECRET_KEY: KEY },
    readFile: async () => FILE,
    connect: (url, key) => {
      connected.push([url, key]);
      return emptyProject();
    },
    ask: async (question) => {
      said.push(question);
      return "restore";
    },
    say: (line) => said.push(line),
    ...changes,
  });
  return { ok, said: said.join("\n"), connected };
}

describe("the restore command", () => {
  it("shows the backup's counts and the project's last four letters, asks, then says it finished", async () => {
    const { ok, said, connected } = await run();

    expect(ok).toBe(true);
    expect(connected).toEqual([[URL_SETTING, KEY]]);
    expect(said).not.toContain("checksum");
    expect(said).toBe(
      [
        "Backup made 2026-12-24 at 08:15 UTC. Rows in it:",
        "  accounts             0",
        "  savings_balances     0",
        "  categories           1",
        "  trips                0",
        "  trip_categories      0",
        "  transactions         0",
        "  reimbursement_links  0",
        "  transaction_parts    0",
        "  rules                0",
        "  budget_amounts       0",
        "  fx_rates             0",
        "  settings             1",
        "",
        "The project is empty. Its ID ends in: wxyz",
        "Compare those four letters with the new project's address in Safari. If they differ, press Return to stop.",
        "Type restore to write the backup into this project: ",
        "Restore finished. Rows now in the project:",
        "  accounts             0",
        "  savings_balances     0",
        "  categories           1",
        "  trips                0",
        "  trip_categories      0",
        "  transactions         0",
        "  reimbursement_links  0",
        "  transaction_parts    0",
        "  rules                0",
        "  budget_amounts       0",
        "  fx_rates             0",
        "  settings             1",
      ].join("\n"),
    );
  });

  it("says when the file has no checksum, before it asks", async () => {
    const { ok, said } = await run({ readFile: async () => DATA_JSON });

    expect(ok).toBe(true);
    const line =
      "This file has no checksum, so a changed value can't be found. Use the zip if you have it.";
    expect(said).toContain(line);
    expect(said.indexOf(line)).toBeLessThan(said.indexOf("Type restore"));
  });

  it("never says the URL, the project's whole ID, the key, a row or an error's text", async () => {
    const failing = () => {
      throw new Error(`${URL_SETTING} ${KEY} SYNTHETIC CATEGORY`);
    };
    // What Postgres answers can quote the row it refused, in any of its fields.
    const refusing = () => {
      const project = emptyProject();
      const text = `${KEY} SYNTHETIC CATEGORY`;
      const error = { code: "SYNTHETIC CATEGORY", message: text, details: text, hint: text };
      const from = (table: string) => ({ ...project.from(table), insert: async () => ({ error }) });
      return { auth: project.auth, from } as unknown as SupabaseClient;
    };
    const runs = [
      await run(),
      await run({ connect: refusing }),
      await run({ connect: failing }),
      await run({ readFile: failing }),
      await run({ ask: failing }),
      await run({ env: { RESTORE_PROJECT_URL: `${URL_SETTING}x`, RESTORE_SECRET_KEY: KEY } }),
      await run({ env: { RESTORE_PROJECT_URL: URL_SETTING, RESTORE_SECRET_KEY: `x${KEY}` } }),
    ];
    for (const { said } of runs) {
      expect(said).not.toContain(ID.slice(0, 16));
      expect(said).not.toContain(KEY);
      expect(said).not.toContain("SYNTHETIC");
      expect(said).not.toContain(USER);
    }
    expect(runs.map(({ ok }) => ok)).toEqual([true, false, false, false, false, false, false]);
  });

  it.each(["", "yes", "wxyz"])("stops when the answer is %j", async (answer) => {
    const { ok, said } = await run({ ask: async () => answer });

    expect(ok).toBe(false);
    expect(said).toContain("Nothing was restored, because you didn't confirm.");
  });

  it("takes the project's URL with a path or spaces, as pasted from the dashboard", async () => {
    const { connected } = await run({
      env: { RESTORE_PROJECT_URL: ` ${URL_SETTING}/rest/v1/ `, RESTORE_SECRET_KEY: ` ${KEY}\n` },
    });
    expect(connected).toEqual([[URL_SETTING, KEY]]);
  });

  it.each([
    ["no file", { paths: [] }],
    ["two files", { paths: ["a.zip", "b.zip"] }],
    ["no URL", { env: { RESTORE_SECRET_KEY: KEY } }],
    ["no key", { env: { RESTORE_PROJECT_URL: URL_SETTING } }],
    ["another site's URL", { env: { RESTORE_PROJECT_URL: "https://example.invalid", RESTORE_SECRET_KEY: KEY } }],
    [
      "a URL that only starts like a project's",
      { env: { RESTORE_PROJECT_URL: `${URL_SETTING}.example.invalid`, RESTORE_SECRET_KEY: KEY } },
    ],
    [
      "a URL without encryption",
      { env: { RESTORE_PROJECT_URL: `http://${ID}.supabase.co`, RESTORE_SECRET_KEY: KEY } },
    ],
    [
      "the publishable key",
      { env: { RESTORE_PROJECT_URL: URL_SETTING, RESTORE_SECRET_KEY: "sb_publishable_SYNTHETIC" } },
    ],
    ["a damaged file", { readFile: async () => strToU8("{") }],
  ])("connects to nothing with %s", async (_name, changes) => {
    const { ok, connected } = await run(changes);

    expect(ok).toBe(false);
    expect(connected).toEqual([]);
  });

  it("names the local sandbox, which has no project ID", async () => {
    const { said } = await run({
      env: { RESTORE_PROJECT_URL: "http://127.0.0.1:54321", RESTORE_SECRET_KEY: KEY },
    });
    expect(said).toContain("The project is empty. It's the local sandbox on this Mac.");
  });
});
