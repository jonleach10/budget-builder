import { addRow, changeRow, Refused, type MemoryTables, type Row } from "./memoryTables";

/**
 * What the database's `set_reimbursement` and `set_split` do, by hand, in the same order
 * and with the same words, because the app tells its refusals apart by them.
 * `demoParity.test.ts` runs both on the same rows.
 */

const sumOf = (rows: readonly Row[], column: string) =>
  rows.reduce((sum, row) => sum + Number(row[column]), 0);

const rowWith = (rows: readonly Row[], id: unknown) => rows.find((row) => row.id === id);

/** The value every row shares, or null when they differ or one has none. */
function shared(rows: readonly Row[], column: string): unknown {
  const values = new Set(rows.map((row) => row[column]));
  return values.size === 1 ? [...values][0] : null;
}

type LinkArgs = {
  p_reimbursement_id: string;
  p_links: readonly { payment_id: string; amount_minor: number; counted_minor: number }[];
};

export function setReimbursement(tables: MemoryTables, { p_reimbursement_id: id, p_links }: LinkArgs): void {
  const { transactions } = tables.rows;
  const moneyIn = rowWith(transactions, id);
  if (moneyIn === undefined) throw new Refused("This session can't use that row.");
  if (Number(moneyIn.amount_minor) <= 0 || moneyIn.hidden === true || moneyIn.transfer_pair_id !== null) {
    throw new Refused("That row can't be a reimbursement.");
  }

  tables.rows.reimbursement_links = tables.rows.reimbursement_links.filter(
    ({ reimbursement_id }) => reimbursement_id !== id,
  );
  changeRow(tables, "transactions", moneyIn, {
    type: "reimbursement",
    category_id: null,
    category_source: null,
    suggested_category_id: null,
  });
  const mine = p_links.map(({ payment_id, amount_minor, counted_minor }) => {
    const payment = rowWith(transactions, payment_id);
    if (payment === undefined) throw new Refused("This session can't use a payment on the list.");
    addRow(tables, "reimbursement_links", {
      reimbursement_id: id,
      payment_id,
      amount_minor,
      currency: moneyIn.currency,
      counted_minor,
      counted_currency: payment.currency,
    });
    return { payment, amount_minor, counted_minor };
  });
  if (
    mine.some(
      ({ payment }) =>
        payment.type !== "spending" || payment.hidden === true || Number(payment.amount_minor) >= 0,
    )
  ) {
    throw new Refused("A link names a row that isn't a payment it can cover.");
  }
  const areWorthTheSame = ({ payment, amount_minor, counted_minor }: (typeof mine)[number]) => {
    const [inRate, outRate] = [Number(moneyIn.base_rate), Number(payment.base_rate)];
    return (
      moneyIn.currency === payment.currency ||
      Math.abs(amount_minor * inRate - counted_minor * outRate) <= Math.max(inRate, outRate)
    );
  };
  if (!mine.every(areWorthTheSame)) {
    throw new Refused("The two amounts of a link aren't worth the same.");
  }
  if (sumOf(mine, "amount_minor") > Number(moneyIn.amount_minor)) {
    throw new Refused("The parts add up to more than the reimbursement.");
  }
  for (const { payment } of mine) {
    const counted = tables.rows.reimbursement_links.filter(
      (link) =>
        link.payment_id === payment.id &&
        rowWith(transactions, link.reimbursement_id)?.type === "reimbursement",
    );
    if (sumOf(counted, "counted_minor") > -Number(payment.amount_minor)) {
      throw new Refused("The parts add up to more than a payment.");
    }
  }
}

type SplitArgs = { p_transaction_id: string; p_parts: readonly Row[] };

const TRIP_FIELDS = ["trip_id", "trip_category_id"] as const;

const canBeSplit = ({ hidden, transfer_pair_id, type }: Row) =>
  hidden === false &&
  transfer_pair_id === null &&
  (type === null || type === "spending" || type === "personal" || type === "split");

/** A split row's trip is the one all its parts share, or none. */
function tripOf(row: Row, parts: readonly Row[], asked: readonly Row[]): Row {
  if (row.type !== "split") return { trip_id: row.trip_id, trip_category_id: row.trip_category_id };
  const trip = Object.fromEntries(TRIP_FIELDS.map((field) => [field, shared(parts, field)]));
  const differs = parts.some((part) => TRIP_FIELDS.some((field) => part[field] !== trip[field]));
  if (differs && asked.some((part) => !("trip_id" in part))) {
    throw new Refused("The parts differ in trip or trip category, so each one has to name its own.");
  }
  return trip;
}

export function setSplit(tables: MemoryTables, { p_transaction_id: id, p_parts: asked }: SplitArgs): void {
  const row = rowWith(tables.rows.transactions, id);
  if (row === undefined) throw new Refused("This session can't use that row.");
  if (!canBeSplit(row)) throw new Refused("That row can't be split.");
  if (asked.length === 0 && row.type !== "split") throw new Refused("That row isn't split.");
  if (asked.some((part) => "trip_id" in part !== "trip_category_id" in part)) {
    throw new Refused("A part has to name both its trip and its trip category, or neither.");
  }
  const isPaidBack = tables.rows.reimbursement_links.some(
    ({ payment_id, reimbursement_id }) =>
      payment_id === id &&
      rowWith(tables.rows.transactions, reimbursement_id)?.type === "reimbursement",
  );
  if (isPaidBack) throw new Refused("That row has a reimbursement linked.");

  const isPart = ({ transaction_id }: Row) => transaction_id === id;
  const trip = tripOf(row, tables.rows.transaction_parts.filter(isPart), asked);
  tables.rows.transaction_parts = tables.rows.transaction_parts.filter((part) => !isPart(part));
  asked.forEach((part, position) =>
    addRow(tables, "transaction_parts", {
      ...("trip_id" in part ? {} : trip),
      ...part,
      transaction_id: id,
      position,
      currency: row.currency,
    }),
  );
  const isGone = asked.length === 0;
  changeRow(tables, "transactions", row, {
    type: isGone ? "spending" : "split",
    category_id: null,
    category_source: null,
    suggested_category_id: null,
    ...(isGone ? trip : { trip_id: null, trip_category_id: null }),
  });
  const isNegative = Number(row.amount_minor) < 0;
  const addsUp =
    asked.length >= 2 &&
    sumOf(asked, "amount_minor") === row.amount_minor &&
    asked.every((part) => Number(part.amount_minor) < 0 === isNegative);
  if (!isGone && !addsUp) throw new Refused("The parts don't add up to the row.");
}
