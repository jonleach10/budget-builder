import * as Sentry from "@sentry/nextjs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PLANTED_PATH, plantedError } from "@/features/monitoring/__fixtures__/plantedError";
import { startReportsCollector, type CollectedReport, type ReportsCollector } from "@/sandbox/reportsCollector";
import { onRequestError, register } from "./instrumentation";

/**
 * Next's two server hooks, called as Next calls them, with the SDK's own
 * sender. The key names a collector on this machine.
 */

let collector: ReportsCollector;

beforeEach(async () => {
  collector = await startReportsCollector(0);
});

afterEach(async () => {
  await Sentry.getClient()?.close(2000);
  Sentry.getCurrentScope().setClient(undefined);
  await collector.close();
  vi.unstubAllEnvs();
});

async function crash(): Promise<CollectedReport[]> {
  await register();
  await onRequestError(
    plantedError("TypeError", ["    at loadBudget (/var/task/.next/server/chunks/ssr/a.js:12:3456)"]),
    { path: PLANTED_PATH, method: "GET", headers: { cookie: "session=sample-session" } },
    {
      routerKind: "App Router",
      routePath: "/(app)/transactions/page",
      routeType: "render",
      renderSource: "react-server-components",
      revalidateReason: undefined,
    },
  );
  await Sentry.flush(2000);
  return (await fetch(`${collector.url}/reports`)).json() as Promise<CollectedReport[]>;
}

const keyFor = ({ url }: ReportsCollector) => `${url.replace("//", "//madeupkey@")}/1`;

describe("Next's server hooks", () => {
  it("send a scrubbed report of a crash to the key's address", async () => {
    vi.stubEnv("NEXT_RUNTIME", "nodejs");
    vi.stubEnv("NEXT_PUBLIC_SENTRY_DSN", keyFor(collector));

    const reports = await crash();

    expect(reports).toHaveLength(1);
    expect(JSON.parse(reports[0].body.split("\n")[2])).toMatchObject({
      transaction: "/transactions",
      exception: { values: [{ type: "TypeError" }] },
    });
    for (const value of ["SAMPLE", "sample-session", "groceries", "month="]) {
      expect(JSON.stringify(reports)).not.toContain(value);
    }
  });

  it("send nothing without a key, even with the SDK's own setting set", async () => {
    vi.stubEnv("NEXT_RUNTIME", "nodejs");
    vi.stubEnv("NEXT_PUBLIC_SENTRY_DSN", undefined);
    vi.stubEnv("SENTRY_DSN", keyFor(collector));

    expect(await crash()).toEqual([]);
    expect(Sentry.getClient()).toBeUndefined();
  });
});
