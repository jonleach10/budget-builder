import type { PGlite } from "@electric-sql/pglite";
import { REDACTED } from "@/features/import/redact";
import { insertTransaction, OTHER, OWNER } from "./harness";

/** The owner's other accounts, so rows can pair, and one is German. */
export const SAVINGS = "00000000-0000-4000-8000-0000000000a3";
export const CARD = "00000000-0000-4000-8000-0000000000a4";
export const GIRO = "00000000-0000-4000-8000-0000000000a5";
export const DINING = "00000000-0000-4000-8000-0000000000a6";

/** Adds the accounts and the second category the random rows use. */
export async function addReviewAccounts(db: PGlite): Promise<void> {
  await db.exec(`
    insert into public.accounts (id, user_id, name, last_four, format, currency, country)
      values
        ('${SAVINGS}', '${OWNER.id}', 'Savings', '2222', 'chase-bank', 'USD', 'US'),
        ('${CARD}', '${OWNER.id}', 'Card', '3333', 'chase-card', 'USD', 'US'),
        ('${GIRO}', '${OWNER.id}', 'Girokonto', '4444', 'commerzbank', 'EUR', 'DE');
    insert into public.categories (id, user_id, name)
      values ('${DINING}', '${OWNER.id}', 'Dining');
  `);
}

/** A small seeded generator, so a failing case can be run again from its seed. */
export function randomFrom(seed: number) {
  let state = seed >>> 0;
  const next = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const pick = <T>(items: readonly T[]): T => items[Math.floor(next() * items.length)];
  return { next, pick, chance: (odds: number) => next() < odds };
}

const quoted = (text: string) => `'${text.replaceAll("'", "''")}'`;

/**
 * Made-up rows crowded onto a few merchants, amounts and days, in every review
 * state: no type, each type, confirmed and other categories, hidden, possible
 * duplicates, paired transfers, labels, and the bank fields Review doesn't show.
 * The rival user gets rows too, which no read of the owner's may return.
 */
export async function addRandomRows(
  db: PGlite,
  seed: number,
  count: number,
): Promise<void> {
  const random = randomFrom(seed);
  const accounts = [OWNER.accountId, SAVINGS, CARD, GIRO];
  const dates = [
    "2025-12-29",
    "2026-01-02",
    "2026-10-01",
    "2026-10-02",
    "2026-10-04",
    "2026-10-05",
    "2026-10-09",
    "2026-11-02",
  ];
  const descriptions = [
    "SYNTHETIC GROCER",
    "synthetic grocer",
    "PARCELPOINT MKTPL*7Q",
    "ONLINE TRANSFER",
    "PAYMENT THANK YOU",
    "SAMPLE RENT",
    `${REDACTED} SAMPLE PAYEE`,
    REDACTED,
    "",
    "TRANSIT PASS",
  ];
  const statements: string[] = [];

  for (let index = 0; index < count; index += 1) {
    const account = random.pick(accounts);
    const euro = account === GIRO;
    const minor = random.pick([-50000, 50000, -1250, 1250, -81240, 81240, -999, 0]);
    const type = random.pick([null, null, null, null, "spending", "spending", "spending", "income", "transfer", "transfer", "saved", "personal"]);
    const categoryId =
      type === "spending" && random.chance(0.6)
        ? random.pick([OWNER.categoryId, DINING])
        : null;
    const extra: Record<string, string> = {
      account_id: quoted(account),
      posted_on: quoted(random.pick(dates)),
      amount_minor: String(minor),
      currency: euro ? "'EUR'" : "'USD'",
      base_amount_minor: String(euro ? Math.round(minor * 1.08) : minor),
      base_rate: euro ? "'1.08'" : "'1'",
      description: quoted(random.pick(descriptions)),
      hidden: random.chance(0.1) ? "true" : "false",
      possible_duplicate: random.chance(0.12) ? "true" : "false",
    };
    if (type !== null) extra.type = quoted(type);
    if (categoryId !== null) {
      extra.category_id = quoted(categoryId);
      extra.category_source = quoted(
        random.pick(["manual", "manual", "manual", "rule", "history", "bank-type"]),
      );
    }
    if (random.chance(0.3)) {
      extra.suggested_category_id = quoted(random.pick([OWNER.categoryId, DINING]));
    }
    if (random.chance(0.2)) extra.ppd_id = quoted(random.pick(["PPD1", "PPD2"]));
    if (random.chance(0.1)) extra.ordering_party_id = quoted("OP1");
    if (random.chance(0.12)) extra.transfer_number = quoted(random.pick(["T1", "T2", "T3"]));
    if (account === CARD) {
      extra.bank_type = quoted(random.chance(0.6) ? "Payment" : "Sale");
    } else if (random.chance(0.2)) {
      extra.bank_type = quoted("DEBIT");
    }
    if (type === "transfer" && random.chance(0.5)) {
      extra.transfer_pair_id = quoted(
        `00000000-0000-4000-9000-00000000000${random.pick([1, 2, 3, 4])}`,
      );
    }
    if (random.chance(0.15)) extra.note = quoted(random.pick(["SYNTHETIC LABEL", " "]));
    if (random.chance(0.3)) extra.purchased_on = quoted("2026-09-30");
    if (random.chance(0.3)) extra.balance_minor = String(index * 100);
    if (random.chance(0.2)) extra.purpose = quoted("SYNTHETIC PURPOSE");
    if (random.chance(0.1)) {
      extra.original_amount_minor = String(Math.abs(minor));
      extra.original_currency = "'GBP'";
      extra.original_rate = "'1.25'";
    }
    statements.push(insertTransaction(OWNER, `random-${seed}-${index}`, extra));
  }

  for (let index = 0; index < 5; index += 1) {
    statements.push(
      insertTransaction(OTHER, `rival-${seed}-${index}`, {
        description: "'SYNTHETIC GROCER'",
      }),
    );
  }
  await db.exec(statements.join(";\n"));
}
