import type {
  CountableRow,
  CountedRow,
} from "@/features/reimbursements/countedAmounts";
import type { Money } from "@/lib/money";
import { inPositionOrder } from "@/lib/ordering";
import { checkSplit } from "./checkSplit";
import { SplitError } from "./errors";
import { runningShares } from "./runningShares";

/** One of the pieces a split row was divided into. The type is text, as it's stored. */
export type SplitPart = {
  id: string;
  /** The bank row it's a part of. */
  transactionId: string;
  position: number;
  /** Signed as the bank row, in its currency. */
  amount: Money;
  type: string;
  category: string | null;
  /** The owner's name for it. */
  name: string | null;
};

type SplittableRow = CountedRow<CountableRow & { category: string | null }>;

/** Null on a row that isn't a part. */
type PartFields = { partId: string | null; partName: string | null };

/** A split row's parts in their order, each with its share of the row's saved USD amount. */
export function sharedParts(
  row: { amount: Money; base: Money },
  parts: readonly SplitPart[],
): (SplitPart & { base: Money })[] {
  const ordered = inPositionOrder(parts);
  const amounts = ordered.map(({ amount }) => amount);
  // A split that's stored wrong would otherwise make the month wrong unseen.
  if (checkSplit(row.amount, amounts).problem !== null) {
    throw new SplitError("bad-split");
  }

  const shares = runningShares(
    row.base.minor,
    amounts.map(({ minor }) => minor),
  );
  return ordered.map((part, index) => ({
    ...part,
    base: { minor: shares[index], currency: row.base.currency },
  }));
}

function rowsFor<Row extends SplittableRow>(
  row: Row,
  parts: readonly SplitPart[],
): (Row & PartFields)[] {
  return sharedParts(row, parts).map(({ id, type, category, amount, base, name }) => ({
    ...row,
    type,
    category,
    amount,
    base,
    counted: amount,
    countedBase: base,
    partId: id,
    partName: name,
  }));
}

/**
 * The rows every total reads, with a split row's parts in place of it. Give it
 * what `countRows` gives.
 *
 * A part is its bank row with its own type, category and amounts, so it keeps
 * the row's ID, date and account. Rows with the same ID are one bank row, which
 * is how a visit is counted once. The parts of a row that isn't split, or isn't
 * here, are ignored.
 */
export function partsInPlace<Row extends SplittableRow>(
  rows: readonly Row[],
  parts: readonly SplitPart[],
): (Row & PartFields)[] {
  const partsByRow = new Map<string, SplitPart[]>();
  for (const part of parts) {
    const others = partsByRow.get(part.transactionId);
    if (others === undefined) partsByRow.set(part.transactionId, [part]);
    else others.push(part);
  }

  return rows.flatMap((row) =>
    row.type === "split"
      ? rowsFor(row, partsByRow.get(row.id) ?? [])
      : [{ ...row, partId: null, partName: null }],
  );
}
