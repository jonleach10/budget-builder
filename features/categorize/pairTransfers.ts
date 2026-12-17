import type {
  Account,
  StatementFormat,
  Transaction,
} from "@/features/import/types";
import { hasText } from "./text";

const CARD_PAYMENT_MAX_DAYS = 5;
const SAME_AMOUNT_MAX_DAYS = 3;

const CARD_PAYMENT_BANK_TYPE = "Payment";
const MS_PER_DAY = 24 * 60 * 60 * 1000;

export type PairingAccount = Pick<Account, "id" | "format">;

export type RowId = Pick<Transaction, "accountId" | "fingerprint">;

export type TransferEvidence = "transfer-number" | "card-payment";

export type TransferPair = {
  evidence: TransferEvidence;
  moneyOut: RowId;
  moneyIn: RowId;
};

export type UncertainReason = TransferEvidence | "same-amount";

/** Rows that may belong together, for JL to decide. */
export type UncertainMatch = {
  reason: UncertainReason;
  rows: RowId[];
};

export type PairingResult = {
  pairs: TransferPair[];
  uncertain: UncertainMatch[];
  unpairedCardPayments: RowId[];
};

type OpenRow = Transaction & { format: StatementFormat; day: number };

/** Two rows that may be one transfer. */
type Link = [OpenRow, OpenRow];

function rowId({ accountId, fingerprint }: RowId): RowId {
  return { accountId, fingerprint };
}

function compareText(a: string, b: string): number {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

function compareRowIds(a: RowId, b: RowId): number {
  return (
    compareText(a.accountId, b.accountId) ||
    compareText(a.fingerprint, b.fingerprint)
  );
}

function isCardRow(row: OpenRow): boolean {
  return row.format === "chase-card";
}

/**
 * The rows any evidence can judge. A zero amount moved no money, a card row
 * other than a payment can't be half of a transfer, and an unlisted account has
 * no known format.
 */
function openRows(
  rows: readonly Transaction[],
  accounts: readonly PairingAccount[],
): OpenRow[] {
  const formats = new Map(accounts.map(({ id, format }) => [id, format]));
  return rows.flatMap((row) => {
    const format = formats.get(row.accountId);
    if (format === undefined || row.amount.minor === 0) return [];
    const open = {
      ...row,
      format,
      // A date alone parses as UTC, so a clock change can't skip or repeat a day.
      day: Date.parse(row.postedOn) / MS_PER_DAY,
    };
    return isCardRow(open) && row.bankType !== CARD_PAYMENT_BANK_TYPE
      ? []
      : [open];
  });
}

export type TransferSide = Pick<Transaction, "accountId" | "amount">;

/**
 * Whether two rows could be the two sides of one transfer, by what never
 * changes on a row: two accounts, one currency, and money that moved out of one
 * and into the other.
 */
export function canBeOneTransfer(a: TransferSide, b: TransferSide): boolean {
  return (
    a.accountId !== b.accountId &&
    a.amount.currency === b.amount.currency &&
    a.amount.minor !== 0 &&
    a.amount.minor === -b.amount.minor
  );
}

function canPair(a: OpenRow, b: OpenRow): boolean {
  return canBeOneTransfer(a, b);
}

function isWithinDays(a: OpenRow, b: OpenRow, days: number): boolean {
  return Math.abs(a.day - b.day) <= days;
}

function isMoneyOut(row: OpenRow): boolean {
  return row.amount.minor < 0;
}

function moneyOutFirst(a: OpenRow, b: OpenRow): [OpenRow, OpenRow] {
  return isMoneyOut(a) ? [a, b] : [b, a];
}

function toPair(
  a: OpenRow,
  b: OpenRow,
  evidence: TransferEvidence,
): TransferPair {
  const [moneyOut, moneyIn] = moneyOutFirst(a, b);
  return { evidence, moneyOut: rowId(moneyOut), moneyIn: rowId(moneyIn) };
}

function toUncertain(
  rows: readonly OpenRow[],
  reason: UncertainReason,
): UncertainMatch {
  return { reason, rows: rows.map(rowId).sort(compareRowIds) };
}

function groupByNumber(rows: readonly OpenRow[]): OpenRow[][] {
  const groups = new Map<string, OpenRow[]>();
  for (const row of rows) {
    const number = row.transferNumber;
    if (!hasText(number)) continue;
    const group = groups.get(number);
    if (group === undefined) groups.set(number, [row]);
    else group.push(row);
  }
  return [...groups.values()];
}

/** Rows with one currency and amount, by day, each with its place in the input. */
type AmountBucket = { days: number[]; rows: OpenRow[]; places: number[] };

function amountKey(currency: string, minor: number): string {
  return `${currency} ${minor}`;
}

function bucketByAmount(rows: readonly OpenRow[]): Map<string, AmountBucket> {
  const entries = new Map<string, { row: OpenRow; place: number }[]>();
  rows.forEach((row, place) => {
    // A row with no readable date is never within days of another.
    if (Number.isNaN(row.day)) return;
    const key = amountKey(row.amount.currency, row.amount.minor);
    const list = entries.get(key);
    if (list === undefined) entries.set(key, [{ row, place }]);
    else list.push({ row, place });
  });

  const buckets = new Map<string, AmountBucket>();
  for (const [key, list] of entries) {
    list.sort((a, b) => a.row.day - b.row.day || a.place - b.place);
    buckets.set(key, {
      days: list.map(({ row }) => row.day),
      rows: list.map(({ row }) => row),
      places: list.map(({ place }) => place),
    });
  }
  return buckets;
}

/** The first index whose day is `day` or later, in days sorted ascending. */
function firstFrom(days: readonly number[], day: number): number {
  let low = 0;
  let high = days.length;
  while (low < high) {
    const middle = (low + high) >>> 1;
    if (days[middle] < day) low = middle + 1;
    else high = middle;
  }
  return low;
}

/**
 * Each row linked to every other that could be its other side within `maxDays`,
 * in the order of `rows`, then of `others`. Only rows with the opposite amount
 * can pair, so each row looks in one bucket and only at the days near its own.
 */
function linksWithin(
  rows: readonly OpenRow[],
  others: readonly OpenRow[],
  maxDays: number,
): Link[] {
  const buckets = bucketByAmount(others);
  return rows.flatMap((row) => {
    const bucket = buckets.get(amountKey(row.amount.currency, -row.amount.minor));
    if (bucket === undefined) return [];

    const found: { place: number; other: OpenRow }[] = [];
    // A day of slack each side, so rounding can't drop a row; isWithinDays decides.
    const last = row.day + maxDays + 1;
    for (
      let at = firstFrom(bucket.days, row.day - maxDays - 1);
      at < bucket.days.length && bucket.days[at] <= last;
      at += 1
    ) {
      const other = bucket.rows[at];
      if (canPair(row, other) && isWithinDays(row, other, maxDays)) {
        found.push({ place: bucket.places[at], other });
      }
    }
    return found
      .sort((a, b) => a.place - b.place)
      .map(({ other }): Link => [row, other]);
  });
}

/**
 * Splits links into groups, where linked rows always share a group. A group
 * comes after every group whose last link came before its own last link, so
 * the order is the same as merging each link into the groups it touches.
 */
function linkGroups(links: readonly Link[]): Link[][] {
  const parent = new Map<OpenRow, OpenRow>();
  function rootOf(row: OpenRow): OpenRow {
    let root = row;
    for (let up = parent.get(root); up !== undefined && up !== root; up = parent.get(root)) {
      root = up;
    }
    for (let at = row; at !== root; ) {
      const up = parent.get(at) as OpenRow;
      parent.set(at, root);
      at = up;
    }
    return root;
  }

  for (const [a, b] of links) {
    if (!parent.has(a)) parent.set(a, a);
    if (!parent.has(b)) parent.set(b, b);
    const rootA = rootOf(a);
    const rootB = rootOf(b);
    if (rootA !== rootB) parent.set(rootA, rootB);
  }

  const groups = new Map<OpenRow, { links: Link[]; last: number }>();
  links.forEach((link, index) => {
    const root = rootOf(link[0]);
    const group = groups.get(root);
    if (group === undefined) groups.set(root, { links: [link], last: index });
    else {
      group.links.push(link);
      group.last = index;
    }
  });
  return [...groups.values()]
    .sort((a, b) => a.last - b.last)
    .map((group) => group.links);
}

function rowsIn(links: readonly Link[]): Set<OpenRow> {
  return new Set(links.flat());
}

/** A group of one link means each row has exactly one candidate: the other. */
function settleCardLinks(links: readonly Link[], result: PairingResult): void {
  for (const group of linkGroups(links)) {
    if (group.length === 1) {
      result.pairs.push(toPair(...group[0], "card-payment"));
    } else {
      result.uncertain.push(toUncertain([...rowsIn(group)], "card-payment"));
    }
  }
}

function judgeNumbers(rows: readonly OpenRow[], result: PairingResult): void {
  for (const group of groupByNumber(rows)) {
    if (group.length < 2) continue;
    const [a, b] = group;
    if (group.length === 2 && canPair(a, b)) {
      result.pairs.push(toPair(a, b, "transfer-number"));
    } else {
      result.uncertain.push(toUncertain(group, "transfer-number"));
    }
  }
}

/** Opposite amounts alone are too common to prove a transfer, so none pair. */
function flagSameAmounts(rows: readonly OpenRow[], result: PairingResult): void {
  const moneyOut = rows.filter(isMoneyOut);
  const moneyIn = rows.filter((row) => !isMoneyOut(row));
  const links = linksWithin(moneyOut, moneyIn, SAME_AMOUNT_MAX_DAYS);
  for (const group of linkGroups(links)) {
    result.uncertain.push(toUncertain([...rowsIn(group)], "same-amount"));
  }
}

function inStableOrder(result: PairingResult): PairingResult {
  const firstRow = (match: UncertainMatch) => match.rows[0];
  return {
    pairs: [...result.pairs].sort((a, b) =>
      compareRowIds(a.moneyOut, b.moneyOut),
    ),
    uncertain: [...result.uncertain].sort((a, b) =>
      compareRowIds(firstRow(a), firstRow(b)),
    ),
    unpairedCardPayments: [...result.unpairedCardPayments].sort(compareRowIds),
  };
}

/**
 * Finds the transfers among the rows open to pairing.
 *
 * Evidence goes strongest first: transfer number, card payment, then the same
 * amount alone, which is never enough to pair. Each kind judges all its rows at
 * once, so the result doesn't depend on input order. A row that evidence pairs
 * or calls uncertain takes no part in anything weaker, so it lands in one result
 * at most. A row with a transfer number is only ever judged by that number,
 * because its other side would carry the same one.
 *
 * Rows in two currencies never pair. Dates and amounts alone can't prove such a
 * transfer, so the owner sets one by hand.
 */
export function pairTransfers(
  rows: readonly Transaction[],
  accounts: readonly PairingAccount[],
): PairingResult {
  const open = openRows(rows, accounts);
  const result: PairingResult = {
    pairs: [],
    uncertain: [],
    unpairedCardPayments: [],
  };

  judgeNumbers(open, result);

  const unnumbered = open.filter((row) => !hasText(row.transferNumber));
  const cardPayments = unnumbered.filter(isCardRow);
  const bankRows = unnumbered.filter((row) => !isCardRow(row));

  const cardLinks = linksWithin(cardPayments, bankRows, CARD_PAYMENT_MAX_DAYS);
  settleCardLinks(cardLinks, result);
  const judgedByCard = rowsIn(cardLinks);
  result.unpairedCardPayments = cardPayments
    .filter((row) => !judgedByCard.has(row))
    .map(rowId);

  flagSameAmounts(
    bankRows.filter((row) => !judgedByCard.has(row)),
    result,
  );

  return inStableOrder(result);
}
