import {
  aggregate,
  cell,
  formatValue,
  type BenchResult,
  type Row,
  type Section,
} from "./result.ts";

/** Renders one result as Markdown, medians first, with every table built from the raw samples. */

type Column = { metric: string; stat: "median" | "p95"; title: string };

const PAGE_COLUMNS: readonly Column[] = [
  { metric: "readyMs", stat: "median", title: "Content ready, median" },
  { metric: "readyMs", stat: "p95", title: "Content ready, p95" },
  { metric: "ttfbMs", stat: "median", title: "TTFB" },
  { metric: "dclMs", stat: "median", title: "DOMContentLoaded" },
  { metric: "loadMs", stat: "median", title: "Load" },
  { metric: "transferBytes", stat: "median", title: "Transferred" },
  { metric: "jsBytes", stat: "median", title: "JS transferred" },
  { metric: "requests", stat: "median", title: "Requests" },
];

const TIMED: Record<string, readonly Column[]> = {
  nav: [
    { metric: "readyMs", stat: "median", title: "Click to content, median" },
    { metric: "readyMs", stat: "p95", title: "p95" },
  ],
  // A write that shows its result before the server answers has both: shownMs
  // for the result on screen, settledMs for the server's answer landing.
  interaction: [
    { metric: "shownMs", stat: "median", title: "Click to shown, median" },
    { metric: "settledMs", stat: "median", title: "Click to settled, median" },
    { metric: "settledMs", stat: "p95", title: "p95" },
  ],
  import: [
    { metric: "doneMs", stat: "median", title: "Import to finished, median" },
    { metric: "doneMs", stat: "p95", title: "p95" },
    { metric: "newRows", stat: "median", title: "New rows" },
    { metric: "fileBytes", stat: "median", title: "File size" },
  ],
  auth: [
    { metric: "readyMs", stat: "median", title: "Click to next screen, median" },
    { metric: "readyMs", stat: "p95", title: "p95" },
  ],
  db: [
    { metric: "pgCalls", stat: "median", title: "DB statements" },
    { metric: "pgMs", stat: "median", title: "DB time" },
    { metric: "pgCallsAuthenticated", stat: "median", title: "As authenticated" },
    { metric: "pgCallsAuthAdmin", stat: "median", title: "As auth admin" },
    { metric: "apiServerRest", stat: "median", title: "REST from server" },
    { metric: "apiServerRpc", stat: "median", title: "RPC from server" },
    { metric: "apiServerAuth", stat: "median", title: "Auth from server" },
    { metric: "apiBrowserTotal", stat: "median", title: "API from browser" },
  ],
  build: [
    { metric: "wallMs", stat: "median", title: "Wall time" },
    { metric: "uncompressedBytes", stat: "median", title: "Size" },
  ],
  seed: [{ metric: "wallMs", stat: "median", title: "Wall time" }],
};

const TITLES: Record<Section, string> = {
  page: "Page loads",
  "first-hit": "First hit of each route after the server starts (one sample)",
  nav: "Client-side navigation (sidebar link click to target content visible)",
  interaction: "Interactions (click to UI settled)",
  import: "CSV import, end to end (Import click to Import Finished)",
  auth: "Sign-in screens",
  db: "Database and API cost per page or action (median per load)",
  build: "Build and dev loop",
  seed: "Seeding",
};

function label(row: Pick<Row, "name" | "mode">): string {
  return row.mode ? `${row.name} (${row.mode})` : row.name;
}

function table(
  rows: readonly Row[],
  columns: readonly Column[],
  firstTitle: string,
): string {
  const byName = new Map<string, Row[]>();
  for (const row of rows) {
    const key = label(row);
    byName.set(key, [...(byName.get(key) ?? []), row]);
  }

  const head = `| ${[firstTitle, ...columns.map(({ title }) => title), "n"].join(" | ")} |`;
  const rule = `|${[firstTitle, ...columns, "n"].map(() => " --- ").join("|")}|`;
  const lines = [...byName.entries()].map(([name, group]) => {
    const values = columns.map(({ metric, stat }) => {
      const found = group.find((row) => row.metric === metric);
      return found === undefined ? "–" : formatValue(metric, found.summary[stat]);
    });
    const n = Math.max(...group.map((row) => row.summary.n));
    const errors = Math.max(...group.map((row) => row.errors));
    const count = errors > 0 ? `${n} (${errors} failed)` : String(n);
    return `| ${[cell(name), ...values, count].join(" | ")} |`;
  });
  return [head, rule, ...lines].join("\n");
}

export function slowestPages(
  rows: readonly Row[],
  mode = "cold",
  count = 5,
): Row[] {
  return rows
    .filter((row) => row.section === "page" && row.mode === mode && row.metric === "readyMs")
    .filter((row) => Number.isFinite(row.summary.median))
    .sort((a, b) => b.summary.median - a.summary.median)
    .slice(0, count);
}

function list(record: Record<string, string | number | boolean>): string {
  return Object.entries(record)
    .map(([key, value]) => `- ${key}: ${value}`)
    .join("\n");
}

export function renderSummary(result: BenchResult): string {
  const rows = aggregate(result.samples);
  const parts: string[] = [
    `# Benchmark ${result.label}, scale ${result.scale}`,
    "",
    `Started ${result.startedAt}, finished ${result.finishedAt}. Commit ${result.git.sha} on ${result.git.branch}${result.git.dirty ? " (with uncommitted changes)" : ""}.`,
    "",
    "## Machine",
    "",
    list(result.machine),
    "",
    "## Settings",
    "",
    list(result.settings),
    "",
    "## Data",
    "",
    list(result.data),
  ];

  const slowest = slowestPages(rows);
  if (slowest.length > 0) {
    parts.push(
      "",
      "## Slowest routes, cold load, by content-ready median",
      "",
      ...slowest.map(
        (row, index) =>
          `${index + 1}. ${row.name}: ${formatValue(row.metric, row.summary.median)} (p95 ${formatValue(row.metric, row.summary.p95)})`,
      ),
    );
  }

  for (const mode of ["cold", "warm"]) {
    const pages = rows.filter((row) => row.section === "page" && row.mode === mode);
    if (pages.length === 0) continue;
    parts.push(
      "",
      `## ${TITLES.page}, ${mode}`,
      "",
      table(pages.map((row) => ({ ...row, mode: undefined })), PAGE_COLUMNS, "Route"),
    );
  }

  const firstHits = rows.filter((row) => row.section === "first-hit");
  if (firstHits.length > 0) {
    parts.push("", `## ${TITLES["first-hit"]}`, "", table(firstHits, PAGE_COLUMNS.slice(0, 5), "Route"));
  }

  for (const section of ["nav", "interaction", "import", "auth", "db", "build", "seed"] as const) {
    const found = rows.filter((row) => row.section === section);
    if (found.length === 0) continue;
    parts.push("", `## ${TITLES[section]}`, "", table(found, TIMED[section], "Name"));
  }

  if (result.buildRoutes.length > 0) {
    parts.push(
      "",
      "## Routes in the build output",
      "",
      "| Route | Kind | Size | First Load JS |",
      "| --- | --- | --- | --- |",
      ...result.buildRoutes.map(
        (route) =>
          `| ${cell(route.route)} | ${route.kind} | ${route.size ?? "–"} | ${route.firstLoadJs ?? "–"} |`,
      ),
    );
  }

  if (result.notes.length > 0) {
    parts.push("", "## Notes", "", ...result.notes.map((note) => `- ${note}`));
  }
  return `${parts.join("\n")}\n`;
}
