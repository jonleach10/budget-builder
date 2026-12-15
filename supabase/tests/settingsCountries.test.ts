import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import {
  applyMigration,
  createDatabaseBefore,
  createTestDatabase,
  OTHER,
  OWNER,
  passwordOnly,
  runAs,
  withMfa,
} from "./harness";

const MIGRATION = "20261215120000_settings_countries.sql";

describe("settings.countries", () => {
  let db: PGlite;

  beforeAll(async () => {
    db = await createTestDatabase();
  }, 60_000);

  it("starts unset, so the app asks on first sign-in", async () => {
    const { rows } = await runAs(db, withMfa(OWNER), (tx) =>
      tx.query<{ countries: string | null }>(
        "select countries from public.settings",
      ),
    );
    expect(rows).toEqual([{ countries: null }]);
  });

  it.each(["us-only", "us-and-germany"])(
    "lets the owner with MFA choose %s",
    async (choice) => {
      const { rows } = await runAs(db, withMfa(OWNER), async (tx) => {
        await tx.query("update public.settings set countries = $1", [choice]);
        return tx.query<{ countries: string }>(
          "select countries from public.settings",
        );
      });
      expect(rows).toEqual([{ countries: choice }]);
    },
  );

  it("lets an owner with no settings row save a choice", async () => {
    const { rows } = await runAs(db, withMfa(OWNER), async (tx) => {
      await tx.exec("delete from public.settings");
      await tx.query(
        `insert into public.settings (countries) values ('us-only')
         on conflict (user_id) do update set countries = excluded.countries`,
      );
      return tx.query<{ user_id: string; countries: string }>(
        "select user_id, countries from public.settings",
      );
    });
    expect(rows).toEqual([{ user_id: OWNER.id, countries: "us-only" }]);
  });

  it("refuses a value it doesn't know", async () => {
    await expect(
      runAs(db, withMfa(OWNER), (tx) =>
        tx.query("update public.settings set countries = 'germany-only'"),
      ),
    ).rejects.toThrow(/countries_is_known/);
  });

  it("can't be changed for another user", async () => {
    const { affectedRows } = await runAs(db, withMfa(OTHER), (tx) =>
      tx.query(
        `update public.settings set countries = 'us-only'
         where user_id = '${OWNER.id}'`,
      ),
    );
    expect(affectedRows).toBe(0);
  });

  it("can't be changed without MFA", async () => {
    const { affectedRows } = await runAs(db, passwordOnly(OWNER), (tx) =>
      tx.query("update public.settings set countries = 'us-only'"),
    );
    expect(affectedRows).toBe(0);
  });
});

describe("the countries migration", () => {
  const GERMAN = "00000000-0000-4000-8000-0000000000c1";
  const AMERICAN = "00000000-0000-4000-8000-0000000000c2";
  const NO_ROW = "00000000-0000-4000-8000-0000000000c3";
  let db: PGlite;

  beforeAll(async () => {
    db = await createDatabaseBefore(MIGRATION);
    await db.exec(`
      insert into auth.users (id) values ('${GERMAN}'), ('${AMERICAN}'), ('${NO_ROW}');
      insert into public.settings (user_id) values ('${GERMAN}'), ('${AMERICAN}');
      insert into public.accounts (user_id, name, last_four, format, currency, country) values
        ('${GERMAN}', 'Checking', '1111', 'chase-bank', 'USD', 'US'),
        ('${GERMAN}', 'Girokonto', '3333', 'commerzbank', 'EUR', 'DE'),
        ('${GERMAN}', 'Tagesgeld', '5555', 'commerzbank', 'EUR', 'DE'),
        ('${AMERICAN}', 'Checking', '1111', 'chase-bank', 'USD', 'US'),
        ('${NO_ROW}', 'Girokonto', '3333', 'commerzbank', 'EUR', 'DE');
    `);
    await applyMigration(db, MIGRATION);
  }, 60_000);

  it("keeps both countries for owners with a German account, and asks the rest", async () => {
    const { rows } = await db.query<{ user_id: string; countries: string | null }>(
      "select user_id, countries from public.settings order by user_id",
    );
    expect(rows).toEqual([
      { user_id: GERMAN, countries: "us-and-germany" },
      { user_id: AMERICAN, countries: null },
      { user_id: NO_ROW, countries: "us-and-germany" },
    ]);
  });

  it("leaves base_currency alone", async () => {
    const { rows } = await db.query<{ base_currency: string }>(
      "select distinct base_currency from public.settings",
    );
    expect(rows).toEqual([{ base_currency: "USD" }]);
  });
});
