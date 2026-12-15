import type { Country } from "@/features/budget/budget";
import type { StatementFormat } from "@/features/import/types";
import type { Countries } from "@/features/settings/countries";

/**
 * The accounts an owner can add. A kind fixes the statement format, currency and
 * country, so the owner never types them, and imports match on what it sets.
 */
export const ACCOUNT_KINDS = [
  "chase-checking",
  "chase-savings",
  "chase-card",
  "commerzbank-girokonto",
  "commerzbank-savings",
] as const;
export type AccountKind = (typeof ACCOUNT_KINDS)[number];

export type KindDetails = {
  label: string;
  format: StatementFormat;
  currency: "USD" | "EUR";
  country: Country;
  isSavings: boolean;
};

const US = { currency: "USD", country: "US" } as const;
const GERMANY = { currency: "EUR", country: "DE" } as const;

const KINDS: Record<AccountKind, KindDetails> = {
  "chase-checking": {
    label: "Chase Checking",
    format: "chase-bank",
    ...US,
    isSavings: false,
  },
  "chase-savings": {
    label: "Chase Savings",
    format: "chase-bank",
    ...US,
    isSavings: true,
  },
  "chase-card": {
    label: "Chase Credit Card",
    format: "chase-card",
    ...US,
    isSavings: false,
  },
  "commerzbank-girokonto": {
    label: "Commerzbank Girokonto",
    format: "commerzbank",
    ...GERMANY,
    isSavings: false,
  },
  "commerzbank-savings": {
    label: "Commerzbank Savings",
    format: "commerzbank",
    ...GERMANY,
    isSavings: true,
  },
};

/**
 * Where each format's last four digits come from, matching the adapters: a Chase
 * file's name, and the IBAN on every Commerzbank row.
 */
const LAST_FOUR_HINTS: Record<StatementFormat, string> = {
  "chase-bank":
    "The four digits after Chase in the statement's file name, such as Chase1234_Activity.",
  "chase-card":
    "The four digits after Chase in the statement's file name, such as Chase1234_Activity.",
  commerzbank: "The last four digits of the account's IBAN.",
};

export type KindOption = { value: AccountKind; label: string; hint: string };

export function isAccountKind(value: unknown): value is AccountKind {
  return (ACCOUNT_KINDS as readonly unknown[]).includes(value);
}

export function kindDetails(kind: AccountKind): KindDetails {
  return KINDS[kind];
}

/** US-only offers the Chase kinds. An owner who hasn't chosen gets every kind. */
export function kindsFor(countries: Countries | null): AccountKind[] {
  return ACCOUNT_KINDS.filter(
    (kind) => countries !== "us-only" || KINDS[kind].country === "US",
  );
}

/** The choices the Add Account form shows, in this order. */
export function kindOptions(countries: Countries | null): KindOption[] {
  return kindsFor(countries).map((kind) => ({
    value: kind,
    label: KINDS[kind].label,
    hint: LAST_FOUR_HINTS[KINDS[kind].format],
  }));
}

/** The kind a stored account was added as. A card has no savings kind. */
export function kindOf(account: {
  format: StatementFormat;
  is_savings: boolean;
}): AccountKind {
  switch (account.format) {
    case "chase-bank":
      return account.is_savings ? "chase-savings" : "chase-checking";
    case "chase-card":
      return "chase-card";
    case "commerzbank":
      return account.is_savings ? "commerzbank-savings" : "commerzbank-girokonto";
  }
}
