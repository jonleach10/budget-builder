import { afterEach, describe, expect, it } from "vitest";
import { COLLECTOR_KEY, startReportsCollector, type CollectedReport, type ReportsCollector } from "./reportsCollector.ts";

let collector: ReportsCollector | undefined;

afterEach(async () => {
  await collector?.close();
  collector = undefined;
});

/** On a port the system picks, so a running sandbox's collector isn't in the way. */
async function started(): Promise<ReportsCollector> {
  collector = await startReportsCollector(0);
  return collector;
}

const reportsAt = async (url: string) => (await (await fetch(`${url}/reports`)).json()) as CollectedReport[];

describe("startReportsCollector", () => {
  it("listens on 127.0.0.1 only", async () => {
    const { url } = await started();

    expect(new URL(url).hostname).toBe("127.0.0.1");
  });

  it("has a made-up key that names this machine and no other", () => {
    expect(new URL(COLLECTOR_KEY).origin).toBe("http://127.0.0.1:3101");
  });

  it("keeps each report as it arrived, with its headers", async () => {
    const { url } = await started();
    const response = await fetch(`${url}/api/1/envelope/?sentry_version=7`, {
      method: "POST",
      headers: { "x-sample": "yes" },
      body: '{"a":1}\n{"type":"event"}\n{}',
    });

    expect(response.status).toBe(200);
    // A browser only shows the SDK the answer if the collector allows it.
    expect(response.headers.get("access-control-allow-origin")).toBe("*");
    expect(await reportsAt(url)).toEqual([
      {
        path: "/api/1/envelope/?sentry_version=7",
        headers: expect.objectContaining({ "x-sample": "yes" }),
        body: '{"a":1}\n{"type":"event"}\n{}',
      },
    ]);
  });

  it("forgets every report when asked, so each flow starts from none", async () => {
    const { url } = await started();
    await fetch(`${url}/api/1/envelope/`, { method: "POST", body: "{}" });

    expect((await fetch(`${url}/reports`, { method: "DELETE" })).status).toBe(204);
    expect(await reportsAt(url)).toEqual([]);
  });

  it("stops listening once closed", async () => {
    const { url, close } = await startReportsCollector(0);
    await close();

    await expect(fetch(`${url}/reports`)).rejects.toThrow();
  });
});
