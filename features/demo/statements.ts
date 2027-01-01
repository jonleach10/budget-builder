/**
 * Writes made-up rows as the banks write theirs, so they reach the app through the real
 * parsing and import. The sandbox writes its files with this too.
 */

export type BankRow = {
  date: string;
  description: string;
  minor: number;
  type: string;
};

export type CardRow = {
  date: string;
  postDate: string;
  description: string;
  category: string;
  type: string;
  minor: number;
  memo: string;
};

export type GermanRow = {
  date: string;
  type: string;
  bookingText: string;
  minor: number;
  category: string;
  sender: string;
  recipient: string;
  purpose: string;
};

const OPENING_BALANCE = 500_000;

// Check digits of 00 are never valid, so this can't be a real account.
const IBAN = "DE00123456789012343333";

const CHASE_BANK_HEADER =
  "Details,Posting Date,Description,Amount,Type,Balance,Check or Slip #";
const CHASE_CARD_HEADER =
  "Transaction Date,Post Date,Description,Category,Type,Amount,Memo";
const COMMERZBANK_HEADER =
  "Booking date;Value date;Transaction type;Booking text;Amount;Currency;Account IBAN;Category;Sender;Recipient;Transfer purpose";

function usDate(date: string): string {
  const [year, month, day] = date.split("-");
  return `${month}/${day}/${year}`;
}

export function germanDate(date: string): string {
  const [year, month, day] = date.split("-");
  return `${day}.${month}.${year}`;
}

function decimal(minor: number, separator: string): string {
  const whole = Math.trunc(Math.abs(minor) / 100);
  const sign = minor < 0 ? "-" : "";
  return `${sign}${whole}${separator}${String(Math.abs(minor) % 100).padStart(2, "0")}`;
}

function byDate<Row extends { date: string }>(a: Row, b: Row): number {
  return a.date < b.date ? -1 : a.date > b.date ? 1 : 0;
}

/** Newest first, with a balance that runs through every row like the bank's. */
export function chaseBankFile(
  rows: readonly BankRow[],
  openingBalance = OPENING_BALANCE,
): string {
  let balance = openingBalance;

  const lines = [...rows].sort(byDate).map(({ date, description, minor, type }) => {
    balance += minor;
    const detail = minor < 0 ? "DEBIT" : "CREDIT";
    const amount = decimal(minor, ".");
    return `${detail},${usDate(date)},"${description}",${amount},${type},${decimal(balance, ".")},,`;
  });

  return [CHASE_BANK_HEADER, ...lines.reverse()].join("\n");
}

export function chaseCardFile(rows: readonly CardRow[]): string {
  const lines = [...rows]
    .sort(byDate)
    .reverse()
    .map(({ date, postDate, description, category, type, minor, memo }) =>
      [
        usDate(date),
        usDate(postDate),
        `"${description}"`,
        category,
        type,
        decimal(minor, "."),
        memo,
      ].join(","),
    );

  return [CHASE_CARD_HEADER, ...lines].join("\n");
}

export function commerzbankFile(rows: readonly GermanRow[]): string {
  const lines = [...rows]
    .sort(byDate)
    .reverse()
    .map((row) =>
      [
        germanDate(row.date),
        germanDate(row.date),
        row.type,
        row.bookingText,
        decimal(row.minor, ","),
        "EUR",
        IBAN,
        row.category,
        row.sender,
        row.recipient,
        row.purpose,
      ].join(";"),
    );

  return [COMMERZBANK_HEADER, ...lines].join("\n");
}
