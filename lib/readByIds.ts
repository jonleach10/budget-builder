import type { DatabaseOperation } from "./databaseError";
import { readAllRows, type RowQuery } from "./readAllRows";

/** IDs per request, so the request's address stays short. */
const IDS_PER_READ = 100;

/**
 * The rows with these IDs, read in parallel batches. An ID is all that says which
 * rows are wanted, so nothing from a row is in the request's address, which the
 * database's host logs. Throws `ReadRowsError` if any batch fails.
 */
export async function readByIds<Row>(
  ids: readonly string[],
  buildQuery: (batch: string[]) => RowQuery<Row>,
  operation: DatabaseOperation,
): Promise<Row[]> {
  const wanted = [...new Set(ids)];
  const batches: string[][] = [];
  for (let start = 0; start < wanted.length; start += IDS_PER_READ) {
    batches.push(wanted.slice(start, start + IDS_PER_READ));
  }
  const pages = await Promise.all(
    batches.map((batch) => readAllRows(() => buildQuery(batch), ["id"], { operation })),
  );
  return pages.flat();
}
