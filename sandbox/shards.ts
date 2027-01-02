import type { JSONReport, JSONReportSuite, JSONReportTest } from "@playwright/test/reporter";
import type { ServerMode } from "./mode.ts";

/**
 * How GitHub splits the flows over machines, and what each machine has to run
 * for its result to count. A shard is a list of whole files, because the tests
 * in one file build on each other. Files don't: each starts from what the seed
 * gives. Each shard has a sandbox of its own, and runs its files in the same
 * order as a full run.
 */

type FlowFile = {
  /** Every test the file has, skipped ones included. A test added or removed changes it. */
  tests: number;
  /** How many of them skip themselves in each mode. Left out, none may. */
  skips?: Readonly<Partial<Record<ServerMode, number>>>;
};

type FlowFiles = Readonly<Record<string, FlowFile>>;

/** The sign-ins, and the check that the server is the build that was asked for. */
export const IN_EVERY_SHARD: FlowFiles = {
  "signIn.setup.ts": { tests: 2 },
  "flows/serverMode.spec.ts": { tests: 1 },
};

/** Balanced by how many tests each has. The names are the ones in ci.yml. */
export const SHARDS: Readonly<Record<string, FlowFiles>> = {
  accounts: {
    "flows/accounts.spec.ts": { tests: 33 },
    "flows/addAccount.spec.ts": { tests: 13 },
    "flows/authOutage.spec.ts": { tests: 7 },
    "flows/errorPages.spec.ts": { tests: 14 },
    "flows/lostPages.spec.ts": { tests: 14 },
    "flows/quickAccountChoices.spec.ts": { tests: 29 },
    "flows/recurring.spec.ts": { tests: 12 },
    "flows/splitForm.spec.ts": { tests: 11 },
    "flows/textsApart.spec.ts": { tests: 4 },
  },
  saves: {
    "flows/backup.spec.ts": { tests: 8 },
    "flows/behindTheMenu.spec.ts": { tests: 3 },
    "flows/budget.spec.ts": { tests: 7 },
    "flows/budgetSaves.spec.ts": { tests: 11 },
    "flows/categoryDelete.spec.ts": { tests: 6 },
    "flows/countriesSwitch.spec.ts": { tests: 2 },
    // Development has no report key and no built app. Production has both, so only
    // the test that nothing is sent without a key skips there, and it runs in development.
    "flows/errorReports.spec.ts": { tests: 25, skips: { development: 24, production: 1 } },
    "flows/hiddenPairs.spec.ts": { tests: 1 },
    "flows/lateReplies.spec.ts": { tests: 33 },
    "flows/loggedOutSave.spec.ts": { tests: 1 },
    "flows/lostReplies.spec.ts": { tests: 11 },
    "flows/reimbursementFigures.spec.ts": { tests: 2 },
    "flows/reimbursementLocks.spec.ts": { tests: 3 },
    "flows/reimbursementRow.spec.ts": { tests: 1 },
    "flows/reimbursementScreens.spec.ts": { tests: 8 },
    "flows/splitRow.spec.ts": { tests: 1 },
    "flows/tripBulk.spec.ts": { tests: 2 },
    "flows/trips.spec.ts": { tests: 17 },
  },
  screens: {
    "flows/chooseReimbursement.spec.ts": { tests: 9 },
    "flows/countriesSetup.spec.ts": { tests: 1 },
    "flows/countriesUsOnly.spec.ts": { tests: 15 },
    "flows/demo.spec.ts": { tests: 21 },
    "flows/demoLinks.spec.ts": { tests: 5 },
    "flows/earlyTyping.spec.ts": { tests: 8 },
    "flows/overviewFits.spec.ts": { tests: 3 },
    "flows/quickBack.spec.ts": { tests: 4 },
    "flows/ratesStandIn.spec.ts": { tests: 1 },
    "flows/review.spec.ts": { tests: 15 },
    "flows/reviewGroupEdits.spec.ts": { tests: 3 },
    "flows/rowEdits.spec.ts": { tests: 9 },
    "flows/ruleFromCorrection.spec.ts": { tests: 4 },
    "flows/rulesShare.spec.ts": { tests: 3 },
    "flows/savingsBalance.spec.ts": { tests: 2 },
    "flows/savingsChart.spec.ts": { tests: 2 },
    "flows/savingsEntries.spec.ts": { tests: 7 },
    "flows/screenFits.spec.ts": { tests: 14 },
    "flows/screens.spec.ts": { tests: 28 },
    "flows/secondUser.spec.ts": { tests: 1 },
    "flows/securityHeaders.spec.ts": { tests: 4, skips: { development: 4 } },
    "flows/setupUser.spec.ts": { tests: 2 },
    "flows/sinceLastMonth.spec.ts": { tests: 4 },
    "flows/splitScreens.spec.ts": { tests: 12 },
    "flows/titles.spec.ts": { tests: 13 },
    "flows/transactionFilters.spec.ts": { tests: 6 },
  },
};

/** Every file the shard has to run. Throws for a shard that isn't on the list. */
export function filesIn(shard: string): FlowFiles {
  if (!Object.hasOwn(SHARDS, shard)) {
    throw new Error(`Refused: a shard is one of ${Object.keys(SHARDS).join(", ")}.`);
  }
  return { ...IN_EVERY_SHARD, ...SHARDS[shard] };
}

/** The flow files among them, as sandbox:flows takes them. The sign-ins run whatever it's given. */
export function specsIn(files: FlowFiles): string[] {
  return Object.keys(files).filter((file) => file.startsWith("flows/"));
}

type RanTest = { file: string; title: string; test: JSONReportTest };

function testsIn(suites: readonly JSONReportSuite[]): RanTest[] {
  return suites.flatMap((suite) => [
    ...suite.specs.flatMap(({ file, title, tests }) => tests.map((test) => ({ file, title, test }))),
    ...testsIn(suite.suites ?? []),
  ]);
}

/** Passed at the first try. A test that failed and then passed on a retry didn't. */
function passed({ status, results }: JSONReportTest): boolean {
  return status === "expected" && results.length === 1 && results[0].status === "passed";
}

function problemsInFile(name: string, file: FlowFile, ran: readonly RanTest[], mode: ServerMode): string[] {
  const skipped = ran.filter(({ test }) => test.status === "skipped");
  const failed = ran.filter(({ test }) => test.status !== "skipped" && !passed(test));
  const maySkip = file.skips?.[mode] ?? 0;

  const problems = failed.map(({ title }) => `${name}: "${title}" didn't pass at the first try.`);
  if (ran.length !== file.tests) {
    problems.push(`${name}: ${ran.length} tests, and sandbox/shards.ts lists ${file.tests}.`);
  }
  if (skipped.length !== maySkip) {
    const titles = skipped.map(({ title }) => `"${title}"`).join(", ");
    problems.push(`${name}: ${skipped.length} tests didn't run, and ${maySkip} may skip. ${titles}`.trim());
  }
  return problems;
}

/**
 * Why a shard's run doesn't count, or nothing when every test on the list ran
 * and passed. Playwright's own exit code is 0 when a test skips itself, or when
 * a file has fewer tests than it had, so the report is read as well.
 */
export function problemsIn(report: JSONReport, files: FlowFiles, mode: ServerMode): string[] {
  const ran = testsIn(report.suites);
  const unlisted = new Set(ran.map(({ file }) => file).filter((file) => !Object.hasOwn(files, file)));

  return [
    ...report.errors.map(({ message }) => `Playwright: ${message ?? "an error with no message"}`),
    ...[...unlisted].map((file) => `${file}: it ran, and isn't on this shard's list.`),
    ...Object.entries(files).flatMap(([name, file]) =>
      problemsInFile(name, file, ran.filter((test) => test.file === name), mode),
    ),
  ];
}
