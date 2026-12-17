/**
 * Plain statistics over a benchmark's samples. Percentiles interpolate between
 * the two nearest ranks (the "linear" method, R type 7, numpy's default), so a
 * p95 of 7 samples sits between the 6th and the 7th.
 */

export type Summary = {
  n: number;
  min: number;
  median: number;
  p95: number;
  max: number;
  mean: number;
};

function sorted(values: readonly number[]): number[] {
  return values.filter((value) => Number.isFinite(value)).sort((a, b) => a - b);
}

/** The q-th quantile, q from 0 to 1, of values already sorted. */
function quantileOfSorted(values: readonly number[], q: number): number {
  if (values.length === 0) return Number.NaN;
  const position = (values.length - 1) * q;
  const below = Math.floor(position);
  const above = Math.ceil(position);
  const fraction = position - below;
  return values[below] + (values[above] - values[below]) * fraction;
}

export function quantile(values: readonly number[], q: number): number {
  if (q < 0 || q > 1) throw new Error(`A quantile is from 0 to 1, not ${q}.`);
  return quantileOfSorted(sorted(values), q);
}

export function median(values: readonly number[]): number {
  return quantile(values, 0.5);
}

export function p95(values: readonly number[]): number {
  return quantile(values, 0.95);
}

/** Ignores anything that isn't a finite number, such as a run that timed out. */
export function summarize(values: readonly number[]): Summary {
  const finite = sorted(values);
  const total = finite.reduce((sum, value) => sum + value, 0);
  return {
    n: finite.length,
    min: finite.length > 0 ? finite[0] : Number.NaN,
    median: quantileOfSorted(finite, 0.5),
    p95: quantileOfSorted(finite, 0.95),
    max: finite.length > 0 ? finite[finite.length - 1] : Number.NaN,
    mean: finite.length > 0 ? total / finite.length : Number.NaN,
  };
}

/** Positive when `after` is bigger. NaN when there's nothing to compare. */
export function deltaPercent(before: number, after: number): number {
  if (!Number.isFinite(before) || !Number.isFinite(after) || before === 0) {
    return Number.NaN;
  }
  return ((after - before) / before) * 100;
}

/** How many times faster `after` is: 2 means it takes half the time. */
export function speedUp(before: number, after: number): number {
  if (!Number.isFinite(before) || !Number.isFinite(after) || after <= 0) {
    return Number.NaN;
  }
  return before / after;
}
