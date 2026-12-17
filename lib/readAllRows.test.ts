import { describe, expect, it } from "vitest";
import {
  PAGE_CONCURRENCY,
  readAllRows,
  ReadRowsError,
  type RowQuery,
} from "./readAllRows";

type Row = { id: number };

const SERVER_LIMIT = 1000;

function rowsUpTo(count: number): Row[] {
  return Array.from({ length: count }, (_, index) => ({ id: index + 1 }));
}

/**
 * Behaves as Supabase's API does: it never returns more than the server limit
 * for one request, whatever range is asked for, and a range needs an order to
 * mean the same rows on every request.
 */
function fakeQuery(rows: readonly Row[]) {
  const requests: { orders: string[]; from: number; to: number }[] = [];

  function start(): RowQuery<Row> {
    const orders: string[] = [];
    let from = 0;
    let to = rows.length;

    const query: RowQuery<Row> = {
      order(column) {
        orders.push(column);
        return query;
      },
      range(start, end) {
        from = start;
        to = end;
        return query;
      },
      then(onDone, onFailed) {
        requests.push({ orders, from, to });
        const page = rows.slice(from, Math.min(to + 1, from + SERVER_LIMIT));
        return Promise.resolve({ data: [...page], error: null }).then(
          onDone,
          onFailed,
        );
      },
    };
    return query;
  }

  return { start, requests };
}

describe("readAllRows", () => {
  it("brings back a result longer than one page, whole and in order", async () => {
    const rows = rowsUpTo(2500);
    const { start, requests } = fakeQuery(rows);

    await expect(readAllRows(start, ["id"])).resolves.toEqual(rows);
    expect(requests.map(({ from, to }) => [from, to])).toEqual([
      [0, 999],
      [1000, 1999],
      [2000, 2999],
    ]);
  });

  it("orders every page by the stable columns", async () => {
    const { start, requests } = fakeQuery(rowsUpTo(1500));

    await readAllRows(start, ["month", "id"]);

    expect(requests.map(({ orders }) => orders)).toEqual([
      ["month", "id"],
      ["month", "id"],
    ]);
  });

  it("stops at a short page without asking again", async () => {
    const { start, requests } = fakeQuery(rowsUpTo(10));

    await expect(readAllRows(start, ["id"])).resolves.toHaveLength(10);
    expect(requests).toHaveLength(1);
  });

  it("ends on an empty page when the rows fill a page exactly", async () => {
    const { start, requests } = fakeQuery(rowsUpTo(2000));

    await expect(readAllRows(start, ["id"])).resolves.toHaveLength(2000);
    expect(requests).toHaveLength(3);
  });

  it("gives an empty list for no rows", async () => {
    const { start } = fakeQuery([]);

    await expect(readAllRows(start, ["id"])).resolves.toEqual([]);
  });

  it("never drops a row that lacks an order column", async () => {
    // The order columns are missing from these rows, so nothing is dropped.
    const rows = Array.from({ length: 1500 }, () => ({ name: "same" }));
    const query = (): RowQuery<{ name: string }> => {
      let from = 0;
      const builder: RowQuery<{ name: string }> = {
        order: () => builder,
        range(start) {
          from = start;
          return builder;
        },
        then: (onDone, onFailed) =>
          Promise.resolve({
            data: rows.slice(from, from + SERVER_LIMIT),
            error: null,
          }).then(onDone, onFailed),
      };
      return builder;
    };

    await expect(readAllRows(query, ["id"])).resolves.toHaveLength(1500);
  });

  it("refuses to return part of a result when a later page fails", async () => {
    const rows = rowsUpTo(1500);
    const { start } = fakeQuery(rows);
    let calls = 0;

    const failsOnSecondPage = (): RowQuery<Row> => {
      calls += 1;
      if (calls === 1) return start();
      const query: RowQuery<Row> = {
        order: () => query,
        range: () => query,
        then: (onDone, onFailed) =>
          Promise.resolve({
            data: null,
            error: { message: "SYNTHETIC SECRET ROW TEXT" },
          }).then(onDone, onFailed),
      };
      return query;
    };

    const failure = await readAllRows(failsOnSecondPage, ["id"]).catch(
      (error: unknown) => error,
    );

    expect(failure).toBeInstanceOf(ReadRowsError);
    expect(String(failure)).not.toContain("SYNTHETIC");
  });
});

/**
 * Behaves as Supabase's API does, and gives a count when asked. Each request
 * answers on a later turn of the event loop, so requests asked for together are
 * in flight together. It records how many were in flight at once, and each
 * request's wave: 1 plus the latest wave that had answered before it was asked,
 * so the highest wave is the number of round trips made one after another.
 */
function countedTable(start: readonly Row[]) {
  const rows = [...start];
  const requests: { from: number; counted: boolean; wave: number }[] = [];
  let inFlight = 0;
  let mostInFlight = 0;
  let answeredWave = 0;
  const beforeAnswer: ((request: number) => void)[] = [];

  function query(options: { count?: "exact" }): RowQuery<Row> {
    let from = 0;
    const builder: RowQuery<Row> = {
      order: () => builder,
      range(first) {
        from = first;
        return builder;
      },
      then(onDone, onFailed) {
        const wave = answeredWave + 1;
        const index = requests.push({
          from,
          counted: options.count === "exact",
          wave,
        });
        inFlight += 1;
        mostInFlight = Math.max(mostInFlight, inFlight);
        return new Promise<{ data: Row[]; error: null; count: number | null }>(
          (resolve) =>
            setTimeout(() => {
              for (const hook of beforeAnswer) hook(index);
              inFlight -= 1;
              answeredWave = Math.max(answeredWave, wave);
              resolve({
                data: rows.slice(from, from + SERVER_LIMIT),
                error: null,
                count: options.count === "exact" ? rows.length : null,
              });
            }, 0),
        ).then(onDone, onFailed);
      },
    };
    return builder;
  }

  /** Saves a row before the given request answers, as another tab could. */
  function saveBefore(request: number, row: Row) {
    beforeAnswer.push((index) => {
      if (index !== request) return;
      rows.push(row);
      rows.sort((a, b) => a.id - b.id);
    });
  }

  return {
    query,
    requests,
    saveBefore,
    mostInFlight: () => mostInFlight,
    serialRoundTrips: () => Math.max(0, ...requests.map(({ wave }) => wave)),
  };
}

describe("readAllRows with a count", () => {
  it("asks for the count on the first page only", async () => {
    const table = countedTable(rowsUpTo(2500));

    await expect(readAllRows(table.query, ["id"])).resolves.toEqual(
      rowsUpTo(2500),
    );
    expect(table.requests.map(({ counted }) => counted)).toEqual([
      true,
      false,
      false,
    ]);
  });

  it("reads a short result in one round trip, as before", async () => {
    const table = countedTable(rowsUpTo(10));

    await expect(readAllRows(table.query, ["id"])).resolves.toHaveLength(10);
    expect(table.requests).toHaveLength(1);
  });

  it("asks for the pages after the first at once, so any size costs 2 round trips up to the cap", async () => {
    const table = countedTable(rowsUpTo(4500));

    await expect(readAllRows(table.query, ["id"])).resolves.toEqual(
      rowsUpTo(4500),
    );
    expect(table.requests.map(({ from }) => from)).toEqual([
      0, 1000, 2000, 3000, 4000,
    ]);
    expect(table.mostInFlight()).toBe(PAGE_CONCURRENCY);
    expect(table.serialRoundTrips()).toBe(2);
  });

  it("never has more pages in flight than the cap", async () => {
    const table = countedTable(rowsUpTo(9500));

    await expect(readAllRows(table.query, ["id"])).resolves.toEqual(
      rowsUpTo(9500),
    );
    expect(table.requests).toHaveLength(10);
    expect(table.mostInFlight()).toBe(PAGE_CONCURRENCY);
    // 1 counted page, then 9 pages 4 at a time.
    expect(table.serialRoundTrips()).toBe(1 + Math.ceil(9 / PAGE_CONCURRENCY));
  });

  it("gives the same rows in the same order as reading a page after another", async () => {
    const rows = rowsUpTo(3210).map(({ id }) => ({ id: id * 7 }));
    const counted = countedTable(rows);
    const serial = fakeQuery(rows);

    expect(await readAllRows(counted.query, ["id"])).toEqual(
      await readAllRows(serial.start, ["id"]),
    );
  });

  it("asks once more when the rows fill the last page exactly", async () => {
    const table = countedTable(rowsUpTo(2000));

    await expect(readAllRows(table.query, ["id"])).resolves.toHaveLength(2000);
    expect(table.requests.map(({ from }) => from)).toEqual([0, 1000, 2000]);
  });

  it("keeps each row once when a row saved during the read moves the pages along", async () => {
    const table = countedTable(rowsUpTo(1500).map(({ id }) => ({ id: id * 2 })));
    // Saved between the first page and the second, ahead of both, so the first
    // page's last row is the second page's first.
    table.saveBefore(2, { id: 1 });

    const rows = await readAllRows(table.query, ["id"]);

    const ids = rows.map(({ id }) => id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toEqual([...ids].sort((a, b) => a - b));
    for (let id = 2; id <= 3000; id += 2) expect(ids).toContain(id);
  });

  it("reads past the count when rows saved during the read fill the last page", async () => {
    const table = countedTable(rowsUpTo(2000).map(({ id }) => ({ id: id * 2 })));
    for (const id of [1, 3, 5]) table.saveBefore(2, { id });

    const rows = await readAllRows(table.query, ["id"]);

    const ids = rows.map(({ id }) => id);
    expect(new Set(ids).size).toBe(ids.length);
    for (let id = 2; id <= 4000; id += 2) expect(ids).toContain(id);
    expect(table.requests.map(({ from }) => from)).toEqual([0, 1000, 2000]);
  });

  it("asks for the first pages together when told to, so 2,500 rows take 1 round trip", async () => {
    const table = countedTable(rowsUpTo(2500));

    await expect(
      readAllRows(table.query, ["id"], { firstWave: 3 }),
    ).resolves.toEqual(rowsUpTo(2500));
    expect(table.requests.map(({ from, counted }) => [from, counted])).toEqual([
      [0, true],
      [1000, false],
      [2000, false],
    ]);
    expect(table.serialRoundTrips()).toBe(1);
  });

  it.each([0, 10, 999, 1000, 1001, 1999, 2000, 2999, 3000, 3001, 4500, 9500])(
    "gives the same rows in the same order with a first wave, for %i rows",
    async (count) => {
      const rows = rowsUpTo(count).map(({ id }) => ({ id: id * 3 }));
      const serial = fakeQuery(rows);
      const table = countedTable(rows);

      expect(await readAllRows(table.query, ["id"], { firstWave: 3 })).toEqual(
        await readAllRows(serial.start, ["id"]),
      );
      expect(table.mostInFlight()).toBeLessThanOrEqual(PAGE_CONCURRENCY);
    },
  );

  it.each([
    [10, 1],
    [2000, 1],
    [2999, 1],
    [3000, 2],
    [4500, 2],
  ])("with a first wave of 3, %i rows take %i round trips", async (count, rounds) => {
    const table = countedTable(rowsUpTo(count));

    await readAllRows(table.query, ["id"], { firstWave: 3 });

    expect(table.serialRoundTrips()).toBe(rounds);
  });

  it("reads past the first wave when rows saved during the read fill its last page", async () => {
    const table = countedTable(rowsUpTo(2000).map(({ id }) => ({ id: id * 2 })));
    for (let id = 1; id < 2000; id += 2) table.saveBefore(3, { id });

    const rows = await readAllRows(table.query, ["id"], { firstWave: 3 });

    const ids = rows.map(({ id }) => id);
    expect(new Set(ids).size).toBe(ids.length);
    for (let id = 2; id <= 4000; id += 2) expect(ids).toContain(id);
  });

  it("takes a first page longer than a page as every row, from a server with no limit", async () => {
    // Without the order column, as the confirmed rows are read, so a repeat
    // can't be told apart and would be kept.
    const rows = Array.from({ length: 1500 }, (_, index) => ({ name: `row ${index}` }));
    const noLimit = (): RowQuery<{ name: string }> => {
      const query: RowQuery<{ name: string }> = {
        order: () => query,
        range: () => query,
        then: (onDone, onFailed) =>
          Promise.resolve({ data: [...rows], error: null, count: null }).then(
            onDone,
            onFailed,
          ),
      };
      return query;
    };

    await expect(readAllRows(noLimit, ["id"], { firstWave: 3 })).resolves.toEqual(rows);
  });

  it("gives a short first page alone, whatever the pages asked for with it did", async () => {
    const table = countedTable(rowsUpTo(10));
    let requests = 0;
    const laterPagesFail = (options: { count?: "exact" }): RowQuery<Row> => {
      requests += 1;
      if (requests === 1) return table.query(options);
      const query: RowQuery<Row> = {
        order: () => query,
        range: () => query,
        then: (onDone, onFailed) =>
          Promise.resolve({ data: null, error: { message: "SYNTHETIC" } }).then(
            onDone,
            onFailed,
          ),
      };
      return query;
    };

    await expect(
      readAllRows(laterPagesFail, ["id"], { firstWave: 3 }),
    ).resolves.toEqual(rowsUpTo(10));
  });

  it("refuses part of a result when a page of the first wave fails and its rows are needed", async () => {
    const table = countedTable(rowsUpTo(2500));
    let requests = 0;
    const secondFails = (options: { count?: "exact" }): RowQuery<Row> => {
      requests += 1;
      if (requests !== 2) return table.query(options);
      const query: RowQuery<Row> = {
        order: () => query,
        range: () => query,
        then: (onDone, onFailed) =>
          Promise.resolve({
            data: null,
            error: { message: "SYNTHETIC SECRET ROW TEXT" },
          }).then(onDone, onFailed),
      };
      return query;
    };

    const failure = await readAllRows(secondFails, ["id"], { firstWave: 3 }).catch(
      (error: unknown) => error,
    );

    expect(failure).toBeInstanceOf(ReadRowsError);
    expect(String(failure)).not.toContain("SYNTHETIC");
  });

  it("refuses to return part of a result when a page asked for at once fails", async () => {
    const table = countedTable(rowsUpTo(4500));
    let requests = 0;
    const failsOnThirdPage = (options: { count?: "exact" }): RowQuery<Row> => {
      requests += 1;
      if (requests !== 3) return table.query(options);
      const query: RowQuery<Row> = {
        order: () => query,
        range: () => query,
        then: (onDone, onFailed) =>
          Promise.resolve({
            data: null,
            error: { message: "SYNTHETIC SECRET ROW TEXT" },
          }).then(onDone, onFailed),
      };
      return query;
    };

    const failure = await readAllRows(failsOnThirdPage, ["id"]).catch(
      (error: unknown) => error,
    );

    expect(failure).toBeInstanceOf(ReadRowsError);
    expect(String(failure)).not.toContain("SYNTHETIC");
  });
});
