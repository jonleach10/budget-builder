import { describe, expect, it, vi } from "vitest";
import type { Countries } from "@/features/settings/countries";
import {
  addAccount,
  NAME_LIMIT,
  renameAccount,
  type AccountRow,
  type AccountStore,
} from "./accountChanges";

const CHECKING: AccountRow = {
  id: "acc-checking",
  name: "Joint Checking",
  last_four: "1111",
  format: "chase-bank",
  currency: "USD",
  country: "US",
  is_savings: false,
};

function fakeStore(
  rows: readonly AccountRow[] | null = [CHECKING],
  countries: Countries | null | "failed" = "us-and-germany",
) {
  return {
    countries: vi.fn(async () => countries),
    list: vi.fn(async () => rows),
    insert: vi.fn<AccountStore["insert"]>(async () => ({ id: "acc-new" })),
    rename: vi.fn<AccountStore["rename"]>(async () => "done"),
  } satisfies AccountStore;
}

const NOT_SAVED = { ok: false, message: "The account wasn't saved. Try again." };
const GONE = {
  ok: false,
  message:
    "This account no longer exists. Reload the page to see the current list.",
};
const DUPLICATE_CHASE_BANK = {
  ok: false,
  message:
    "There's already a Chase checking or savings account with these last four digits. Check the digits, then try again.",
};

const CARD_INPUT = { kind: "chase-card", name: "  Joint Card ", lastFour: " 2222 " };

describe("addAccount", () => {
  it("stores the kind's format, currency, country and savings flag with the trimmed fields", async () => {
    const store = fakeStore();

    expect(await addAccount(store, CARD_INPUT)).toEqual({
      ok: true,
      accountId: "acc-new",
      notice: "Joint Card added.",
    });
    expect(store.insert).toHaveBeenCalledWith({
      name: "Joint Card",
      last_four: "2222",
      format: "chase-card",
      currency: "USD",
      country: "US",
      is_savings: false,
    });
  });

  it("stores a Commerzbank savings account in EUR, in Germany", async () => {
    const store = fakeStore();

    await addAccount(store, {
      kind: "commerzbank-savings",
      name: "Tagesgeld",
      lastFour: "5555",
    });

    expect(store.insert).toHaveBeenCalledWith({
      name: "Tagesgeld",
      last_four: "5555",
      format: "commerzbank",
      currency: "EUR",
      country: "DE",
      is_savings: true,
    });
  });

  it("lets an owner who hasn't chosen their countries add a German account", async () => {
    const store = fakeStore([], null);

    const result = await addAccount(store, {
      kind: "commerzbank-girokonto",
      name: "Girokonto",
      lastFour: "3333",
    });

    expect(result).toMatchObject({ ok: true });
  });

  it("refuses a German account in US-only mode without writing", async () => {
    const store = fakeStore([], "us-only");

    expect(
      await addAccount(store, {
        kind: "commerzbank-girokonto",
        name: "Girokonto",
        lastFour: "3333",
      }),
    ).toEqual({
      ok: false,
      message:
        "Commerzbank accounts need US and Germany. Choose a Chase account, or change your countries in Settings.",
    });
    expect(store.insert).not.toHaveBeenCalled();
  });

  it.each(["chase-bank", "", "savings"])(
    "refuses the unknown kind %j without writing",
    async (kind) => {
      const store = fakeStore();

      expect(await addAccount(store, { ...CARD_INPUT, kind })).toEqual({
        ok: false,
        message: "Choose an account type.",
      });
      expect(store.insert).not.toHaveBeenCalled();
    },
  );

  it("refuses a blank name without writing", async () => {
    const store = fakeStore();

    expect(await addAccount(store, { ...CARD_INPUT, name: "   " })).toEqual({
      ok: false,
      message: "Enter an account name.",
    });
    expect(store.insert).not.toHaveBeenCalled();
  });

  it("refuses a name over the limit, and takes one at it", async () => {
    const store = fakeStore();
    const long = "A".repeat(NAME_LIMIT + 1);

    expect(await addAccount(store, { ...CARD_INPUT, name: long })).toEqual({
      ok: false,
      message: `Enter a name of ${NAME_LIMIT} characters or fewer.`,
    });
    expect(store.insert).not.toHaveBeenCalled();

    expect(
      await addAccount(store, { ...CARD_INPUT, name: long.slice(1) }),
    ).toMatchObject({ ok: true });
  });

  it.each(["", "123", "12345", "12a4", "１２３４", "-123"])(
    "refuses the last four %j without writing",
    async (lastFour) => {
      const store = fakeStore();

      expect(await addAccount(store, { ...CARD_INPUT, lastFour })).toEqual({
        ok: false,
        message: "Enter the last four digits of the account, such as 1234.",
      });
      expect(store.insert).not.toHaveBeenCalled();
    },
  );

  it("refuses values that aren't text without writing", async () => {
    const store = fakeStore();
    const input = { kind: "chase-card", name: 7, lastFour: 2222 } as unknown as {
      kind: string;
      name: string;
      lastFour: string;
    };

    expect(await addAccount(store, input)).toMatchObject({ ok: false });
    expect(store.insert).not.toHaveBeenCalled();
  });

  it("refuses the same format and last four without writing, whatever the kind", async () => {
    const store = fakeStore();

    expect(
      await addAccount(store, {
        kind: "chase-savings",
        name: "Joint Savings",
        lastFour: "1111",
      }),
    ).toEqual(DUPLICATE_CHASE_BANK);
    expect(store.insert).not.toHaveBeenCalled();
  });

  it("takes the same last four on another format", async () => {
    const store = fakeStore();

    const result = await addAccount(store, { ...CARD_INPUT, lastFour: "1111" });

    expect(result).toMatchObject({ ok: true });
  });

  it("gives the same message when the database catches a duplicate", async () => {
    const store = fakeStore([]);
    store.insert.mockResolvedValue("duplicate");

    expect(
      await addAccount(store, {
        kind: "chase-checking",
        name: "Checking",
        lastFour: "1111",
      }),
    ).toEqual(DUPLICATE_CHASE_BANK);
  });

  it("names a card in the duplicate message", async () => {
    const store = fakeStore([]);
    store.insert.mockResolvedValue("duplicate");

    expect(await addAccount(store, CARD_INPUT)).toEqual({
      ok: false,
      message:
        "There's already a Chase credit card account with these last four digits. Check the digits, then try again.",
    });
  });

  it("reports a failed countries read without writing", async () => {
    const store = fakeStore([CHECKING], "failed");

    expect(await addAccount(store, CARD_INPUT)).toEqual(NOT_SAVED);
    expect(store.insert).not.toHaveBeenCalled();
  });

  it("reports a failed list read without writing", async () => {
    const store = fakeStore(null);

    expect(await addAccount(store, CARD_INPUT)).toEqual(NOT_SAVED);
    expect(store.insert).not.toHaveBeenCalled();
  });

  it("reports a failed write", async () => {
    const store = fakeStore();
    store.insert.mockResolvedValue("failed");

    expect(await addAccount(store, CARD_INPUT)).toEqual(NOT_SAVED);
  });
});

describe("renameAccount", () => {
  it("stores only the trimmed name", async () => {
    const store = fakeStore();

    expect(await renameAccount(store, CHECKING.id, " House Checking ")).toEqual({
      ok: true,
      notice: "Account renamed.",
    });
    expect(store.rename).toHaveBeenCalledWith(CHECKING.id, "House Checking");
  });

  it("refuses a blank name without writing", async () => {
    const store = fakeStore();

    expect(await renameAccount(store, CHECKING.id, " ")).toEqual({
      ok: false,
      message: "Enter an account name.",
    });
    expect(store.rename).not.toHaveBeenCalled();
  });

  it("says so when the account is gone, without writing", async () => {
    const store = fakeStore();

    expect(await renameAccount(store, "missing", "House")).toEqual(GONE);
    expect(store.rename).not.toHaveBeenCalled();
  });

  it("says so when the account goes while renaming", async () => {
    const store = fakeStore();
    store.rename.mockResolvedValue("missing");

    expect(await renameAccount(store, CHECKING.id, "House")).toEqual(GONE);
  });

  it("reports a failed read", async () => {
    expect(await renameAccount(fakeStore(null), CHECKING.id, "House")).toEqual(
      NOT_SAVED,
    );
  });

  it("reports a failed write", async () => {
    const store = fakeStore();
    store.rename.mockResolvedValue("failed");

    expect(await renameAccount(store, CHECKING.id, "House")).toEqual(NOT_SAVED);
  });
});
