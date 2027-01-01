import { addRow, MemoryTableError, type MemoryTables, type Row } from "./memoryTables";

/**
 * What the database's `import_transactions` does, by hand: it stores the rows and rates
 * that are new, pairs the transfers, and counts. `demoParity.test.ts` runs both on the
 * same files and compares what they stored.
 */

type Side = { accountId: string; fingerprint: string };
type ImportArgs = {
  p_rows: readonly Row[];
  p_rates: readonly Row[];
  p_pairs: readonly { moneyOut: Side; moneyIn: Side }[];
};

const isOpen = ({ type, transfer_pair_id, hidden }: Row) =>
  transfer_pair_id === null && hidden === false && (type === null || type === "transfer");

export function importRows(tables: MemoryTables, { p_rows, p_rates, p_pairs }: ImportArgs) {
  const { accounts, fx_rates: rates, transactions } = tables.rows;
  if (p_rows.some((row) => !accounts.some(({ id }) => id === row.account_id))) {
    throw new MemoryTableError("an import row names an account that isn't there");
  }

  for (const rate of p_rates) {
    const isStored = rates.some(
      (stored) =>
        stored.rate_date === rate.rate_date &&
        stored.base === rate.base &&
        stored.quote === rate.quote,
    );
    if (!isStored) addRow(tables, "fx_rates", rate);
  }

  const keyOf = (accountId: unknown, fingerprint: unknown) => `${accountId} ${fingerprint}`;
  const stored = new Map(
    transactions.map((row) => [keyOf(row.account_id, row.fingerprint), row]),
  );
  const added: Row[] = [];
  for (const row of p_rows) {
    const key = keyOf(row.account_id, row.fingerprint);
    if (stored.has(key)) continue;
    const given = Object.fromEntries(Object.entries(row).filter(([, value]) => value !== undefined));
    const saved = addRow(tables, "transactions", given);
    stored.set(key, saved);
    added.push(saved);
  }

  for (const { moneyOut, moneyIn } of p_pairs) {
    const sides = [moneyOut, moneyIn].map((side) =>
      stored.get(keyOf(side.accountId, side.fingerprint)),
    );
    if (sides[0] === sides[1] || !sides.every((side) => side !== undefined && isOpen(side))) continue;
    const pair = { type: "transfer", transfer_pair_id: tables.newId() };
    for (const side of sides) Object.assign(side as Row, pair);
  }

  return {
    new: added.length,
    skipped: p_rows.length - added.length,
    possible_duplicates: added.filter((row) => row.possible_duplicate === true).length,
  };
}
