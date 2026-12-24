import type { DatabaseOperation } from "./databaseError";
import { settle, unsettle } from "./settled";

// Supabase's API returns at most 1,000 rows per request by default.
const PAGE_SIZE = 1000;

/** The most pages asked for at once, after the first. */
export const PAGE_CONCURRENCY = 4;

type RowPage<Row> = {
  data: Row[] | null;
  error: unknown;
  /** How many rows match, when the query asked for a count. */
  count?: number | null;
};

/** Passed to `select`: the first page asks for a count, so the rest can be asked for at once. */
export type CountOption = { count?: "exact" };

export type ReadOptions = {
  /**
   * Pages asked for in the first round trip, the counted one included, for a
   * read that's often longer than a page. Each page past the end costs an empty
   * request in the same round. At most 1 + PAGE_CONCURRENCY. Default 1.
   */
  firstWave?: number;
  /** What the read is for, so a report of its failure can say which one it was. */
  operation?: DatabaseOperation;
};

/**
 * For the reads that often pass a page: every confirmed row, and an account's
 * rows in All Months. Up to 2,999 rows take 1 round trip instead of 2.
 */
export const LONG_READ: ReadOptions = { firstWave: 3 };

/** The parts of a Supabase query this needs, so tests can pass a fake. */
export type RowQuery<Row> = PromiseLike<RowPage<Row>> & {
  order(column: string): RowQuery<Row>;
  range(from: number, to: number): RowQuery<Row>;
};

/** Has a fixed message, because a database error can quote what it read. */
export class ReadRowsError extends Error {
  readonly code?: DatabaseOperation;

  constructor(code?: DatabaseOperation) {
    super("Budget Builder can't read the saved rows. Try again.");
    this.name = "ReadRowsError";
    this.code = code;
  }
}

/**
 * A row read twice, because a row saved during the read moved the pages along,
 * is kept once. The order columns identify a row, so they're its key. A row
 * missing one of them is never taken for another.
 */
function withoutRepeats<Row>(
  rows: readonly Row[],
  stableOrder: readonly string[],
): Row[] {
  const seen = new Set<string>();
  return rows.filter((row) => {
    const values = stableOrder.map(
      (column) => (row as Record<string, unknown>)[column],
    );
    if (values.some((value) => value === undefined)) return true;
    const key = JSON.stringify(values);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/**
 * Reads every page of a query. The first page asks for a count, then the pages
 * it says are left are asked for at once, a few at a time. With `firstWave`, the
 * next pages are asked for alongside the first, before the count is known. A
 * query that gives no
 * count is read a page after another, as before. Either way, reading goes on
 * until a page comes back short, so rows saved during the read aren't cut off.
 *
 * The columns must identify a row, because a range only means the same rows on
 * every request if the order can't change. A failed page throws, so a caller
 * never gets part of a result.
 */
export async function readAllRows<Row>(
  buildQuery: (options: CountOption) => RowQuery<Row>,
  stableOrder: readonly [string, ...string[]],
  { firstWave = 1, operation }: ReadOptions = {},
): Promise<Row[]> {
  async function readPage(index: number, options: CountOption = {}) {
    const ordered = stableOrder.reduce(
      (query, column) => query.order(column),
      buildQuery(options),
    );
    const start = index * PAGE_SIZE;
    const { data, error, count } = await ordered.range(
      start,
      start + PAGE_SIZE - 1,
    );
    if (error || data === null) throw new ReadRowsError(operation);
    return { rows: data, count };
  }

  // Pages asked for alongside the first are held until their rows are needed,
  // so one that isn't needed can't fail the read.
  const wave = Math.min(Math.max(Math.floor(firstWave), 1), 1 + PAGE_CONCURRENCY);
  const firstRead = readPage(0, { count: "exact" });
  const ahead = Array.from({ length: wave - 1 }, (_, index) =>
    settle(readPage(index + 1)),
  );
  const first = await firstRead;
  // A short page is every row. So is a longer one: the server set no limit.
  if (first.rows.length !== PAGE_SIZE) return first.rows;

  const pages: Row[][] = [first.rows];
  for (const page of ahead) {
    pages.push(unsettle(await page).rows);
    // A short page is the end, as it would be read one after another.
    if (pages[pages.length - 1].length < PAGE_SIZE) break;
  }
  if (typeof first.count === "number" && pages[pages.length - 1].length === PAGE_SIZE) {
    const pageCount = Math.ceil(first.count / PAGE_SIZE);
    pages.push(...(await readPagesAtOnce(pages.length, pageCount, readPage)));
  }

  while (pages[pages.length - 1].length === PAGE_SIZE) {
    pages.push((await readPage(pages.length)).rows);
  }
  return withoutRepeats(pages.flat(), stableOrder);
}

/**
 * Reads pages first to end - 1, never more than PAGE_CONCURRENCY at once, and
 * gives them back in page order. After a failure no new page is asked for.
 */
async function readPagesAtOnce<Row>(
  first: number,
  end: number,
  readPage: (index: number) => Promise<{ rows: Row[] }>,
): Promise<Row[][]> {
  const pages: Row[][] = [];
  let next = first;
  let failed = false;

  async function worker() {
    while (!failed && next < end) {
      const index = next;
      next += 1;
      try {
        pages[index - first] = (await readPage(index)).rows;
      } catch (error) {
        failed = true;
        throw error;
      }
    }
  }

  const workers = Math.min(PAGE_CONCURRENCY, Math.max(end - first, 0));
  await Promise.all(Array.from({ length: workers }, worker));
  return pages;
}
