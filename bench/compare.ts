import {
  aggregate,
  cell,
  formatValue,
  isSize,
  isTime,
  rowKey,
  type BenchResult,
  type Row,
} from "./result.ts";
import { deltaPercent, speedUp } from "./stats.ts";

/**
 * Compares two results row by row: the same section, name, mode and metric.
 * Only times and sizes are compared, since a lower one is better for both.
 * Speed-up is before over after, so 10x means a tenth of the time or bytes.
 */

export type Comparison = {
  row: Pick<Row, "section" | "name" | "mode" | "metric">;
  before: Row | null;
  after: Row | null;
  deltaPercent: number;
  speedUp: number;
};

function compared(metric: string): boolean {
  return isTime(metric) || isSize(metric);
}

export function compareRows(
  before: readonly Row[],
  after: readonly Row[],
): Comparison[] {
  const afterByKey = new Map(after.map((row) => [rowKey(row), row]));
  const seen = new Set<string>();
  const comparisons: Comparison[] = [];

  for (const row of before) {
    if (!compared(row.metric)) continue;
    const key = rowKey(row);
    seen.add(key);
    const match = afterByKey.get(key) ?? null;
    comparisons.push({
      row,
      before: row,
      after: match,
      deltaPercent: deltaPercent(row.summary.median, match?.summary.median ?? Number.NaN),
      speedUp: speedUp(row.summary.median, match?.summary.median ?? Number.NaN),
    });
  }

  for (const row of after) {
    if (!compared(row.metric) || seen.has(rowKey(row))) continue;
    comparisons.push({ row, before: null, after: row, deltaPercent: Number.NaN, speedUp: Number.NaN });
  }
  return comparisons;
}

function percent(value: number): string {
  if (!Number.isFinite(value)) return "–";
  const sign = value > 0 ? "+" : "";
  return `${sign}${value.toFixed(1)}%`;
}

function times(value: number): string {
  return Number.isFinite(value) ? `${value.toFixed(2)}x` : "–";
}

function statOf(row: Row | null, stat: "median" | "p95"): string {
  return row === null ? "–" : formatValue(row.metric, row.summary[stat]);
}

function latencyOf(result: BenchResult): number {
  return Number(result.settings.latencyMsEachWay ?? 0);
}

/** Runs from before --auth existed checked tokens locally, as es256 does. */
export function authCheckOf(result: BenchResult): string {
  return String(result.settings.authCheck ?? "es256");
}

export function renderComparison(before: BenchResult, after: BenchResult): string {
  const comparisons = compareRows(aggregate(before.samples), aggregate(after.samples));
  const header = [
    `# ${after.label} against ${before.label}`,
    "",
    `- Before: ${before.label}, scale ${before.scale}, commit ${before.git.sha}, ${before.startedAt}`,
    `- After: ${after.label}, scale ${after.scale}, commit ${after.git.sha}, ${after.startedAt}`,
    "- Delta is the change in the median; speed-up is the before median over the after median, so above 1x is better.",
  ];
  if (before.scale !== after.scale) {
    header.push(`- These runs used different data scales (${before.scale} and ${after.scale}), so they measure volume, not a code change.`);
  }
  const [latencyBefore, latencyAfter] = [before, after].map(latencyOf);
  if (latencyBefore !== latencyAfter) {
    header.push(`- These runs used different latencies (${latencyBefore} and ${latencyAfter} ms each way), so they measure the network, not a code change.`);
  }
  const [authBefore, authAfter] = [before, after].map(authCheckOf);
  if (authBefore !== authAfter) {
    header.push(
      `- These runs checked tokens differently (${authBefore} and ${authAfter}): hs256 calls Auth on every check, as hosted does, and es256 checks locally. They measure that, not a code change.`,
    );
  }

  const lines = [
    ...header,
    "",
    "| Section | Name | Metric | Before median | After median | Delta | Speed-up | Before p95 | After p95 |",
    "| --- | --- | --- | --- | --- | --- | --- | --- | --- |",
    ...comparisons.map(({ row, before: was, after: now, deltaPercent: delta, speedUp: ratio }) =>
      `| ${[
        row.section,
        cell(row.mode ? `${row.name} (${row.mode})` : row.name),
        row.metric,
        statOf(was, "median"),
        statOf(now, "median"),
        percent(delta),
        times(ratio),
        statOf(was, "p95"),
        statOf(now, "p95"),
      ].join(" | ")} |`,
    ),
  ];
  return `${lines.join("\n")}\n`;
}
