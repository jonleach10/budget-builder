import { checkColumn, JOINS, MemoryTableError, type Row, type TableName } from "./memoryTables";

/** Reads the parts of a query that come as text: a select list and an `or` filter. */

export type Test = (row: Row) => boolean;

type Join = { name: string; key: string; inner: boolean; columns: string[] };
export type SelectList = { columns: string[]; joins: Join[] };

/** `name:table!foreign_key(columns)`, with `!inner` when a filter on it picks this table's rows. */
const JOINED_ROW = /(\w+):(\w+)!(\w+)(!inner)?\(([^)]*)\)/g;

const listOf = (text: string) =>
  text
    .split(",")
    .map((column) => column.trim())
    .filter((column) => column !== "");

export function readSelect(table: TableName, list: string): SelectList {
  const joins = [...list.matchAll(JOINED_ROW)].map(([, name, other, key, inner, columns]): Join => {
    const join = JOINS[key];
    if (join === undefined || join.from !== table || join.to !== other) {
      throw new MemoryTableError(`${table} doesn't join ${other} by ${key}`);
    }
    const wanted = listOf(columns);
    for (const column of wanted) checkColumn(join.to, column);
    return { name, key, inner: inner !== undefined, columns: wanted };
  });
  const columns = listOf(list.replaceAll(JOINED_ROW, ""));
  for (const column of columns) checkColumn(table, column);
  return { columns, joins };
}

/** As Postgres compares: a null is never equal to, above or below anything. */
export function compare(operator: string, value: unknown): (stored: unknown) => boolean {
  const known = (test: (stored: string | number) => boolean) => (stored: unknown) =>
    stored !== null && stored !== undefined && test(stored as string | number);
  const wanted = value as string | number;
  switch (operator) {
    case "eq":
      return known((stored) => String(stored) === String(wanted));
    case "neq":
      return known((stored) => String(stored) !== String(wanted));
    case "gte":
      return known((stored) => stored >= wanted);
    case "lte":
      return known((stored) => stored <= wanted);
    case "lt":
      return known((stored) => stored < wanted);
    default:
      throw new MemoryTableError(`there's no filter ${operator}`);
  }
}

/** Splits at commas outside parentheses, as Supabase's API reads the list. */
function splitFilters(list: string): string[] {
  const found: string[] = [];
  let depth = 0;
  let start = 0;
  [...list].forEach((character, at) => {
    if (character === "(") depth += 1;
    if (character === ")") depth -= 1;
    if (character === "," && depth === 0) {
      found.push(list.slice(start, at));
      start = at + 1;
    }
  });
  return [...found, list.slice(start)];
}

function readFilter(table: TableName, filter: string): Test {
  if (filter.startsWith("and(") && filter.endsWith(")")) {
    const tests = splitFilters(filter.slice(4, -1)).map((one) => readFilter(table, one));
    return (row) => tests.every((test) => test(row));
  }
  const [column, operator, ...rest] = filter.split(".");
  const value = rest.join(".");
  checkColumn(table, column);
  if (operator === "is" && value === "null") return (row) => row[column] === null;
  if (operator === "not" && value === "is.null") return (row) => row[column] !== null;
  const test = compare(operator, value);
  return (row) => test(row[column]);
}

/** Takes `column.eq.value`, `column.is.null`, `column.not.is.null` and `and(...)` around a list of those. */
export function readOr(table: TableName, filters: string): Test {
  const tests = splitFilters(filters).map((filter) => readFilter(table, filter));
  return (row) => tests.some((test) => test(row));
}
