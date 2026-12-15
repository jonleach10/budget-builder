/**
 * sandbox:flows [-- --prod] [--reseed] [<spec> ...]
 *
 * A spec is a Playwright file filter, such as budget.spec.ts or flows/review,
 * matched against each flow file's path. The sign-in step runs whatever the
 * filter, because Playwright always runs a project's dependencies in full.
 */

export const FLOW_FLAGS = ["--prod", "--reseed"] as const;

export type FlowArgs = { reseed: boolean; specs: string[] };

export function flowArgs(args: readonly (string | undefined)[]): FlowArgs {
  const given = args.filter((arg): arg is string => Boolean(arg));
  const unknown = given.filter((arg) => arg.startsWith("-") && !(FLOW_FLAGS as readonly string[]).includes(arg));
  if (unknown.length > 0) {
    throw new Error(`Refused: flows takes ${FLOW_FLAGS.join(" and ")}, and spec files by name, not ${unknown.join(", ")}.`);
  }
  return {
    reseed: given.includes("--reseed"),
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
