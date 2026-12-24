/**
 * sandbox:flows [-- --prod] [--reports] [--reseed] [<spec> ...]
 *
 * --reports is for a server started with it: errorReports.spec.ts then reads
 * what the collector got, instead of checking that nothing is sent.
 *
 * A spec is a Playwright file filter, such as budget.spec.ts or flows/review,
 * matched against each flow file's path. The sign-in step runs whatever the
 * filter, because Playwright always runs a project's dependencies in full.
 */

export const FLOW_FLAGS = ["--prod", "--reports", "--reseed"] as const;

export type FlowArgs = { reseed: boolean; reports: boolean; specs: string[] };

export function flowArgs(args: readonly (string | undefined)[]): FlowArgs {
  const given = args.filter((arg): arg is string => Boolean(arg));
  const unknown = given.filter((arg) => arg.startsWith("-") && !(FLOW_FLAGS as readonly string[]).includes(arg));
  if (unknown.length > 0) {
    throw new Error(`Refused: flows takes ${FLOW_FLAGS.join(", ")}, and spec files by name, not ${unknown.join(", ")}.`);
  }
  return {
    reseed: given.includes("--reseed"),
    reports: given.includes("--reports"),
    specs: given.filter((arg) => !arg.startsWith("-")),
  };
}

/**
 * The `npx` arguments for a Playwright run. File filters go before
 * `--project`, because `--project` takes every name after it as a project.
 */
export function playwrightTestArgs(project: string, filters: readonly string[]): string[] {
  return ["playwright", "test", ...filters, "--config", "sandbox/playwright.config.ts", "--project", project];
}
