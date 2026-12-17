import type { Country } from "@/features/budget/budget";
import type { StatementFormat } from "@/features/import/types";
import type { Countries } from "@/features/settings/countries";
import type { ActionResult, WriteResult } from "@/lib/actionResult";
import { isAccountKind, kindDetails, kindsFor } from "./accountKinds";

/** A row of the accounts table, as these changes read it. */
export type AccountRow = {
  id: string;
  name: string;
  last_four: string;
  format: StatementFormat;
  currency: string;
  country: Country;
  is_savings: boolean;
};

/** The columns an added account stores. Row-level security fills user_id. */
export type NewAccount = Omit<AccountRow, "id">;

/** What the Add Account form sends. Every field is checked here. */
export type NewAccountInput = { kind: string; name: string; lastFour: string };

/** The parts of the database this needs, so tests can pass a fake. */
export type AccountStore = {
  /** "failed" means the read failed; null means the owner hasn't chosen. */
  countries(): Promise<Countries | null | "failed">;
  /** Null means the read failed, which is different from having no accounts. */
  list(): Promise<readonly AccountRow[] | null>;
  insert(account: NewAccount): Promise<{ id: string } | "duplicate" | "failed">;
  /** Changes the name and nothing else. */
  rename(id: string, name: string): Promise<WriteResult>;
};

export type AddAccountResult =
  | { ok: true; notice: string; accountId: string }
  | { ok: false; message: string };

/** Long enough for any bank's own name, short enough for the account picker. */
export const NAME_LIMIT = 60;

const LAST_FOUR = /^[0-9]{4}$/;

const NOT_SAVED = {
  ok: false,
  message: "The account wasn't saved. Try again.",
} as const;
const GONE = {
  ok: false,
  message:
    "This account no longer exists. Reload the page to see the current list.",
} as const;

/** How a duplicate names the format, since two kinds can share one. */
const FORMAT_NAMES: Record<StatementFormat, string> = {
  "chase-bank": "Chase checking or savings",
  "chase-card": "Chase credit card",
  commerzbank: "Commerzbank",
};

/**
 * Imports match a file to an account by format and last four, so a second
 * account with both can't be told apart. The digits aren't repeated back.
 */
function duplicate(format: StatementFormat): { ok: false; message: string } {
  return {
    ok: false,
    message: `There's already a ${FORMAT_NAMES[format]} account with these last four digits. Check the digits, then try again.`,
  };
}

export type Check<Value> =
  | { ok: true; value: Value }
  | { ok: false; message: string };

/** The trimmed name, or why it can't be saved. */
export function checkName(name: unknown): Check<string> {
  const clean = typeof name === "string" ? name.trim() : "";
  if (clean === "") return { ok: false, message: "Enter an account name." };
  if (clean.length > NAME_LIMIT) {
    return {
      ok: false,
      message: `Enter a name of ${NAME_LIMIT} characters or fewer.`,
    };
  }
  return { ok: true, value: clean };
}

/** Checks the form and derives the stored columns from the kind. */
function checkNewAccount(
  input: NewAccountInput,
  countries: Countries | null,
  accounts: readonly AccountRow[],
): Check<NewAccount> {
  const { kind } = input;
  if (!isAccountKind(kind)) {
    return { ok: false, message: "Choose an account type." };
  }
  if (!kindsFor(countries).includes(kind)) {
    return {
      ok: false,
      message:
        "Commerzbank accounts need US and Germany. Choose a Chase account, or change your countries in Settings.",
    };
  }
  return checkAccountFields(input, accounts);
}

/**
 * Every check but the countries one, which the form has already made by
 * offering only the kinds the countries allow.
 */
export function checkAccountFields(
  input: NewAccountInput,
  accounts: readonly AccountRow[],
): Check<NewAccount> {
  const { kind } = input;
  if (!isAccountKind(kind)) {
    return { ok: false, message: "Choose an account type." };
  }

  const name = checkName(input.name);
  if (!name.ok) return name;

  const lastFour = typeof input.lastFour === "string" ? input.lastFour.trim() : "";
  if (!LAST_FOUR.test(lastFour)) {
    return {
      ok: false,
      message: "Enter the last four digits of the account, such as 1234.",
    };
  }

  const { format, currency, country, isSavings } = kindDetails(kind);
  if (
    accounts.some(
      (account) => account.format === format && account.last_four === lastFour,
    )
  ) {
    return duplicate(format);
  }

  return {
    ok: true,
    value: {
      name: name.value,
      last_four: lastFour,
      format,
      currency,
      country,
      is_savings: isSavings,
    },
  };
}

export async function addAccount(
  store: AccountStore,
  input: NewAccountInput,
): Promise<AddAccountResult> {
  const countries = await store.countries();
  if (countries === "failed") return NOT_SAVED;
  const accounts = await store.list();
  if (accounts === null) return NOT_SAVED;

  const check = checkNewAccount(input, countries, accounts);
  if (!check.ok) return check;

  const written = await store.insert(check.value);
  if (written === "duplicate") return duplicate(check.value.format);
  if (written === "failed") return NOT_SAVED;
  return {
    ok: true,
    accountId: written.id,
    notice: `${check.value.name} added.`,
  };
}

/**
 * Only the name changes. Imports match on the last four, format and currency,
 * so those stay as the account was added.
 */
export async function renameAccount(
  store: AccountStore,
  id: string,
  name: string,
): Promise<ActionResult> {
  const accounts = await store.list();
  if (accounts === null) return NOT_SAVED;
  if (!accounts.some((account) => account.id === id)) return GONE;

  const check = checkName(name);
  if (!check.ok) return check;

  switch (await store.rename(id, check.value)) {
    case "done":
      return { ok: true, notice: "Account renamed." };
    case "missing":
      return GONE;
    case "failed":
      return NOT_SAVED;
  }
}
