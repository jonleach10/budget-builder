import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { DEFAULT_CATEGORIES } from "@/features/budget/budget";
import { createEmptyDatabase, OTHER, OWNER, runAs, withMfa } from "./harness";

const TEMPLATE = readFileSync(
  fileURLToPath(new URL("../setup-template.sql", import.meta.url)),
  "utf8",
);

type Category = { user_id: string; name: string; position: number };

/** Every user's categories, read past row-level security. */
async function storedCategories(db: PGlite): Promise<Category[]> {
  const { rows } = await db.query<Category>(
    "select user_id, name, position from public.categories order by user_id, position",
  );
  return rows;
}

// Each test runs the committed file as it stands, as the owner does in the
// dashboard's SQL editor: with no session, and nothing filled in.
describe("the setup template", () => {
  let migrated: PGlite;
  let db: PGlite;

  beforeAll(async () => {
    migrated = await createEmptyDatabase();
  }, 60_000);

  beforeEach(async () => {
    db = (await migrated.clone()) as PGlite;
  }, 60_000);

  describe("in a new project with one login", () => {
    beforeEach(async () => {
      await db.exec(`insert into auth.users (id) values ('${OWNER.id}')`);
    });

    it("gives the owner the sixteen default categories, in order", async () => {
      await db.exec(TEMPLATE);

      const { rows } = await runAs(db, withMfa(OWNER), (tx) =>
        tx.query("select name, position from public.categories order by position"),
      );
      expect(rows).toHaveLength(16);
      expect(rows).toEqual(
        DEFAULT_CATEGORIES.map((name, position) => ({ name, position })),
      );
    });

    it("adds no accounts and no settings row, which the app adds", async () => {
      await db.exec(TEMPLATE);

      const { rows } = await db.query(
        `select (select count(*)::int from public.accounts) as accounts,
           (select count(*)::int from public.settings) as settings`,
      );
      expect(rows).toEqual([{ accounts: 0, settings: 0 }]);
    });

    it("refuses a second run and changes nothing", async () => {
      await db.exec(TEMPLATE);
      const before = await storedCategories(db);

      await expect(db.exec(TEMPLATE)).rejects.toThrow(/already has categories/);
      expect(await storedCategories(db)).toEqual(before);
    });

    it("refuses when the owner has added a category of their own", async () => {
      await db.exec(
        `insert into public.categories (user_id, name) values ('${OWNER.id}', 'Pets')`,
      );

      await expect(db.exec(TEMPLATE)).rejects.toThrow(/already has categories/);
      expect(await storedCategories(db)).toEqual([
        { user_id: OWNER.id, name: "Pets", position: 0 },
      ]);
    });
  });

  it("refuses when there are two logins, and adds nothing for either", async () => {
    await db.exec(
      `insert into auth.users (id) values ('${OWNER.id}'), ('${OTHER.id}')`,
    );

    await expect(db.exec(TEMPLATE)).rejects.toThrow(/exactly one login, found 2/);
    expect(await storedCategories(db)).toEqual([]);
  });

  it("refuses when nobody has signed up yet", async () => {
    await expect(db.exec(TEMPLATE)).rejects.toThrow(/exactly one login, found 0/);
  });
});
