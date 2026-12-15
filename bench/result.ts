import { summarize, type Summary } from "./stats.ts";

/**
 * What a benchmark run writes. Every raw sample is kept, so a later reader can
 * summarize it another way. Times are milliseconds, sizes bytes.
 */

export type Section =
  | "build"
  | "seed"
  | "first-hit"
  | "page"
  | "nav"
  | "interaction"
  | "import"
  | "auth"
  | "db";

export const SECTION_ORDER: readonly Section[] = [
  "page",
  "first-hit",
  "nav",
  "interaction",
  "import",
  "auth",
  "db",
  "build",
  "seed",
];

export type Sample = {
  section: Section;
  /** The route, pair, action or command. */
  name: string;
  /** Such as cold or warm for a page load. */
  mode?: string;
  run: number;
  /** Metric name to value. A name ending in Ms is a time, one ending in Bytes a size. */
  metrics: Record<string, number>;
  /** Anything kept for reading later, such as the API paths a page called. */
  detail?: unknown;
  error?: string;
};

export type BuildRoute = { route: string; kind: string; size?: string; firstLoadJs?: string };

export type BenchResult = {
  schema: 1;
  label: string;
  scale: number;
  startedAt: string;
  finishedAt: string;
  git: { sha: string; branch: string; dirty: boolean };
  machine: Record<string, string | number>;
  settings: Record<string, string | number | boolean>;
  data: Record<string, number>;
  buildRoutes: BuildRoute[];
  buildOutputTail: string;
  samples: Sample[];
  notes: string[];
};

export type Row = {
  section: Section;
  name: string;
  mode?: string;
  metric: string;
  summary: Summary;
  errors: number;
};

export function rowKey(row: Pick<Row, "section" | "name" | "mode" | "metric">): string {
  return JSON.stringify([row.section, row.name, row.mode ?? "", row.metric]);
}

/** One row per section, name, mode and metric, in the order they were first seen. */
export function aggregate(samples: readonly Sample[]): Row[] {
  const groups = new Map<string, { row: Omit<Row, "summary">; values: number[] }>();

  for (const sample of samples) {
    const metrics = Object.entries(sample.metrics);
    const names = metrics.length > 0 ? metrics : [["error", Number.NaN] as const];
    for (const [metric, value] of names) {
      const key = rowKey({ ...sample, metric });
      let group = groups.get(key);
      if (group === undefined) {
        group = {
          row: { section: sample.section, name: sample.name, mode: sample.mode, metric, errors: 0 },
          values: [],
        };
        groups.set(key, group);
      }
      if (sample.error !== undefined) group.row.errors += 1;
      else group.values.push(value);
    }
  }

  const rows = [...groups.values()].map(({ row, values }) => ({
    ...row,
    summary: summarize(values),
  }));
  const order = (row: Row) => SECTION_ORDER.indexOf(row.section);
  return rows
    .map((row, index) => ({ row, index }))
    .sort((a, b) => order(a.row) - order(b.row) || a.index - b.index)
    .map(({ row }) => row);
}

export function isTime(metric: string): boolean {
  return /Ms$/.test(metric);
}

export function isSize(metric: string): boolean {
  return /Bytes$/.test(metric);
}

function grouped(value: number, digits = 0): string {
  return value.toLocaleString("en-US", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

/** Such as "1,234 ms", "56.7 KB" or "12". A missing value is a dash. */
export function formatValue(metric: string, value: number): string {
  if (!Number.isFinite(value)) return "–";
  if (isTime(metric)) return `${grouped(value, value < 10 ? 1 : 0)} ms`;
  if (isSize(metric)) return `${grouped(value / 1024, 1)} KB`;
  return grouped(value, Number.isInteger(value) ? 0 : 1);
}

/** A cell's text, with a pipe escaped so it can't split a Markdown table. */
export function cell(text: string): string {
  return text.replaceAll("|", "\\|");
}
