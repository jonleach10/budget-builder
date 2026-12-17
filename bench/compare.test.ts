import { describe, expect, it } from "vitest";
import { compareRows, renderComparison } from "./compare.ts";
import { aggregate, formatValue, type BenchResult, type Sample } from "./result.ts";
import { renderSummary, slowestPages } from "./summary.ts";

function pageSamples(name: string, values: number[], extra: Record<string, number> = {}): Sample[] {
  return values.map((readyMs, index) => ({
    section: "page",
    name,
    mode: "cold",
    run: index + 1,
    metrics: { readyMs, ...extra },
  }));
}

function result(label: string, samples: Sample[]): BenchResult {
  return {
    schema: 1,
    label,
    scale: 1,
    startedAt: "2026-12-15T10:00:00.000Z",
    finishedAt: "2026-12-15T10:30:00.000Z",
    git: { sha: "abc123", branch: "perf/bench-harness", dirty: false },
    machine: { cpu: "test" },
    settings: { runs: 3 },
    data: { transactions: 400 },
    buildRoutes: [{ route: "/budget", kind: "dynamic" }],
    buildOutputTail: "",
    samples,
    notes: ["A note."],
  };
}

describe("aggregate", () => {
  it("summarizes each route, mode and metric, and counts failed runs apart", () => {
    const rows = aggregate([
      ...pageSamples("budget", [300, 100, 200], { requests: 12 }),
      { section: "page", name: "budget", mode: "cold", run: 4, metrics: {}, error: "timed out" },
    ]);

    const ready = rows.find((row) => row.metric === "readyMs");
    expect(ready?.summary.median).toBe(200);
    expect(ready?.summary.n).toBe(3);
    expect(rows.find((row) => row.metric === "requests")?.summary.median).toBe(12);
    expect(rows.find((row) => row.metric === "error")?.errors).toBe(1);
  });

  it("puts page loads before the build", () => {
    const rows = aggregate([
      { section: "build", name: "next build", run: 1, metrics: { wallMs: 60_000 } },
      ...pageSamples("overview", [100]),
    ]);
    expect(rows.map((row) => row.section)).toEqual(["page", "build"]);
  });
});

describe("compareRows", () => {
  it("joins the same route and metric, with delta and speed-up from the medians", () => {
    const before = aggregate(pageSamples("budget", [1000, 1000, 1000]));
    const after = aggregate(pageSamples("budget", [100, 100, 100]));
    const [comparison] = compareRows(before, after);

    expect(comparison.deltaPercent).toBe(-90);
    expect(comparison.speedUp).toBe(10);
  });

  it("keeps a row only one side has, with nothing to compare it to", () => {
    const comparisons = compareRows(
      aggregate(pageSamples("old-route", [100])),
      aggregate(pageSamples("new-route", [100])),
    );
    expect(comparisons.map((c) => [c.row.name, c.before !== null, c.after !== null])).toEqual([
      ["old-route", true, false],
      ["new-route", false, true],
    ]);
    expect(comparisons.every((c) => Number.isNaN(c.speedUp))).toBe(true);
  });

  it("leaves out counts, which aren't times or sizes", () => {
    const rows = aggregate(pageSamples("budget", [100], { requests: 3, jsBytes: 2048 }));
    expect(compareRows(rows, rows).map((c) => c.row.metric)).toEqual(["readyMs", "jsBytes"]);
  });
});

describe("renderComparison", () => {
  it("renders a Markdown table with medians, delta, speed-up and p95", () => {
    const markdown = renderComparison(
      result("before", pageSamples("budget", [1000, 1200, 1100])),
      result("after", pageSamples("budget", [100, 120, 110])),
    );

    expect(markdown).toContain("| page | budget (cold) | readyMs | 1,100 ms | 110 ms | -90.0% | 10.00x |");
  });

  it("warns when the two runs used different scales", () => {
    const scaled = { ...result("after", []), scale: 10 };
    expect(renderComparison(result("before", []), scaled)).toContain("different data scales");
  });

  it("warns when the two runs used different latencies or token checks", () => {
    const old = result("before", []);
    const hosted = { ...result("after", []), settings: { runs: 3, latencyMsEachWay: 20, authCheck: "hs256" } };
    const markdown = renderComparison(old, hosted);

    expect(markdown).toContain("different latencies (0 and 20 ms each way)");
    // A result from before --auth existed checked tokens locally.
    expect(markdown).toContain("checked tokens differently (es256 and hs256)");
    expect(renderComparison(hosted, hosted)).not.toContain("differently");
  });

  it("escapes a pipe in a name, so it can't split the table", () => {
    const markdown = renderComparison(result("a", pageSamples("x|y", [1])), result("b", pageSamples("x|y", [1])));
    expect(markdown).toContain("x\\|y (cold)");
  });
});

describe("renderSummary", () => {
  it("lists the slowest routes and a table per section", () => {
    const markdown = renderSummary(
      result("baseline", [
        ...pageSamples("budget", [900, 1000, 1100]),
        ...pageSamples("overview", [100, 200, 300]),
        { section: "interaction", name: "budget-save-amount", run: 1, metrics: { shownMs: 12, settledMs: 450 } },
        { section: "interaction", name: "budget-previous-month", run: 1, metrics: { settledMs: 100 } },
      ]),
    );

    expect(markdown).toContain("1. budget: 1,000 ms");
    expect(markdown).toContain("## Page loads, cold");
    // A write shows its result, then the server's answer; a month change has only the one time.
    expect(markdown).toContain("| budget-save-amount | 12 ms | 450 ms | 450 ms | 1 |");
    expect(markdown).toContain("| budget-previous-month | – | 100 ms | 100 ms | 1 |");
    expect(markdown).toContain("| /budget | dynamic | – | – |");
  });

  it("orders the slowest routes by median, not by p95", () => {
    const rows = aggregate([
      ...pageSamples("steady", [500, 500, 500]),
      ...pageSamples("spiky", [100, 100, 5000]),
    ]);
    expect(slowestPages(rows).map((row) => row.name)).toEqual(["steady", "spiky"]);
  });
});

describe("formatValue", () => {
  it("writes times in ms, sizes in KB and counts plainly", () => {
    expect(formatValue("readyMs", 1234.4)).toBe("1,234 ms");
    expect(formatValue("readyMs", 2.25)).toBe("2.3 ms");
    expect(formatValue("jsBytes", 2048)).toBe("2.0 KB");
    expect(formatValue("requests", 12)).toBe("12");
    expect(formatValue("readyMs", Number.NaN)).toBe("–");
  });
});
