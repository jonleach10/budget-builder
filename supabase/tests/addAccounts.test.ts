import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import {
  addAccount,
  renameAccount,
  type AccountStore,
} from "@/features/accounts/accountChanges";
import { accountStore } from "@/features/accounts/accountStore";
import { ignoreReports } from "@/features/monitoring/__fixtures__/fakeReporter";
import { databaseClient } from "./databaseClient";
import {
  createTestDatabase,
  OTHER,
  OWNER,
  passwordOnly,
  runAs,
  withMfa,
  type Session,
} from "./harness";

/** The columns accountStore writes for a new account. */
const INSERT_ACCOUNT = `
  insert into public.accounts (name, last_four, format, currency, country, is_savings)
  values ($1, $2, $3, $4, $5, $6)
  returning user_id, name, last_four, format, currency, country, is_savings`;

const CARD = ["Joint Card", "2222", "chase-card", "USD", "US", false];

describe("adding and renaming accounts in the database", () => {
  let db: PGlite;

  beforeAll(async () => {
    db = await createTestDatabase();
  }, 60_000);

  it("lets the owner with MFA add an account, owned by them", async () => {
    const { rows } = await runAs(db, withMfa(OWNER), (tx) =>
      tx.query(INSERT_ACCOUNT, CARD),
    );
    expect(rows).toEqual([
      {
        user_id: OWNER.id,
        name: "Joint Card",
        last_four: "2222",
        format: "chase-card",
        currency: "USD",
        country: "US",
        is_savings: false,
      },
    ]);
  });

  it("lets the owner with MFA rename their account", async () => {
    const { rows } = await runAs(db, withMfa(OWNER), async (tx) => {
      await tx.query("update public.accounts set name = $1 where id = $2", [
        "House Checking",
        OWNER.accountId,
      ]);
      return tx.query("select name, last_four from public.accounts where id = $1", [
        OWNER.accountId,
      ]);
    });
    expect(rows).toEqual([{ name: "House Checking", last_four: "1111" }]);
  });

  it("refuses a second account with the same format and last four", async () => {
    // The seed gives the owner a chase-bank account ending 1111.
    await expect(
      runAs(db, withMfa(OWNER), (tx) =>
        tx.query(INSERT_ACCOUNT, ["Savings", "1111", "chase-bank", "USD", "US", true]),
      ),
    ).rejects.toMatchObject({ code: "23505" });
  });

  it("takes the same last four on another format", async () => {
    const { rows } = await runAs(db, withMfa(OWNER), (tx) =>
      tx.query(INSERT_ACCOUNT, ["Card", "1111", "chase-card", "USD", "US", false]),
    );
    expect(rows).toHaveLength(1);
  });

  it("can't rename another user's account", async () => {
    const { affectedRows } = await runAs(db, withMfa(OTHER), (tx) =>
      tx.query("update public.accounts set name = 'Taken' where id = $1", [
        OWNER.accountId,
      ]),
    );
    expect(affectedRows).toBe(0);
  });

  it("can't add an account without MFA", async () => {
    await expect(
      runAs(db, passwordOnly(OWNER), (tx) => tx.query(INSERT_ACCOUNT, CARD)),
    ).rejects.toThrow(/row-level security/);
  });
});

describe("accountStore against the database", () => {
  let db: PGlite;

  /** The real store, with the countries read fixed, since that's the settings' own test. */
  function store(session: Session = withMfa(OWNER)): AccountStore {
    return {
      ...accountStore(databaseClient(db, session), ignoreReports),
      countries: async () => "us-and-germany",
    };
  }

  beforeAll(async () => {
    // Its own database, because these calls commit, as the app's do.
    db = await createTestDatabase();
  }, 60_000);

  it("adds an account and reads it back", async () => {
    const result = await addAccount(store(), {
      kind: "commerzbank-girokonto",
      name: " Girokonto ",
      lastFour: "3333",
    });

    expect(result).toMatchObject({ ok: true, notice: "Girokonto added." });
    const accounts = await store().list();
    expect(accounts).toContainEqual({
      id: result.ok ? result.accountId : "",
      name: "Girokonto",
      last_four: "3333",
      format: "commerzbank",
      currency: "EUR",
      country: "DE",
      is_savings: false,
    });
  });

  it("turns the database's duplicate into the duplicate message", async () => {
    const stale: AccountStore = { ...store(), list: async () => [] };

    expect(
      await addAccount(stale, {
        kind: "chase-savings",
        name: "Savings",
        lastFour: "1111",
      }),
    ).toEqual({
      ok: false,
      message:
        "There's already a Chase checking or savings account with these last four digits. Check the digits, then try again.",
    });
  });

  it("renames an account and changes nothing else", async () => {
    expect(await renameAccount(store(), OWNER.accountId, "House Checking")).toEqual({
      ok: true,
      notice: "Account renamed.",
    });
    const accounts = await store().list();
    expect(accounts?.find(({ id }) => id === OWNER.accountId)).toEqual({
      id: OWNER.accountId,
      name: "House Checking",
      last_four: "1111",
      format: "chase-bank",
      currency: "USD",
      country: "US",
      is_savings: false,
    });
  });

  it("finds nothing to rename in another user's accounts", async () => {
    const theirs = store(withMfa(OTHER));

    expect(await theirs.rename(OWNER.accountId, "Taken")).toBe("missing");
    expect(await renameAccount(theirs, OWNER.accountId, "Taken")).toMatchObject({
      ok: false,
    });
  });

  it("stores nothing for a password-only session", async () => {
    const result = await addAccount(store(passwordOnly(OWNER)), {
      kind: "chase-card",
      name: "Card",
      lastFour: "9999",
    });

    expect(result).toEqual({ ok: false, message: "The account wasn't saved. Try again." });
  });
});
