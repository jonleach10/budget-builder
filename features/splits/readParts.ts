import type { SplitPart } from "./splitRows";

/** A part as a read of its bank row joins it. */
export type StoredPart = {
  id: string;
  position: number;
  amount_minor: number;
  type: string;
  category_id: string | null;
  /** The owner's name for it. Left out by a read that shows no row's text. */
  note?: string | null;
};

type RowWithParts = {
  id: string;
  currency: string;
  parts?: readonly StoredPart[];
};

const FIGURES = "id, position, amount_minor, type, category_id";

/** Names the foreign key it goes by, so the read fails if the key ever changes. */
const joined = (columns: string) =>
  `parts:transaction_parts!parts_transaction_fkey(${columns})`;

/** Joins each row's parts to it, in the request that reads the rows. */
export const PART_COLUMNS = joined(`${FIGURES}, note`);

/** With each part's trip too, for a save, which has to give it back. */
export const PART_TRIP_COLUMNS = joined(`${FIGURES}, note, trip_id, trip_category_id`);

/** Only which trips the parts are in. */
export const PART_TRIP_ID_COLUMNS = joined("trip_id");

/** With no name, for a screen that shows no row's text. */
export const PART_FIGURE_COLUMNS = joined(FIGURES);

/**
 * The parts that came with the rows. A part is always in its row's currency,
 * which the foreign key holds, so it isn't read twice. `categoryOf` says what a
 * category is called by whoever reads the parts.
 */
export function partsOfRows(
  rows: readonly RowWithParts[],
  categoryOf: (id: string | null) => string | null,
): SplitPart[] {
  return rows.flatMap(({ id: transactionId, currency, parts = [] }) =>
    parts.map(({ id, position, amount_minor, type, category_id, note }) => ({
      id,
      transactionId,
      position,
      amount: { minor: amount_minor, currency },
      type,
      category: categoryOf(category_id),
      name: note ?? null,
    })),
  );
}
