import { createServer, get, type IncomingHttpHeaders } from "node:http";
import type { AddressInfo } from "node:net";
import * as Sentry from "@sentry/nextjs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BudgetError } from "@/features/budget/errors";
import { DatabaseError } from "@/lib/databaseError";
import { fakeSender, linesOf, PLANTED, PLANTED_MESSAGE, PLANTED_PATH, plantedError } from "./__fixtures__/plantedError";
import { withoutTimes } from "./__fixtures__/withoutTimes";
import { reportRequestError, startServerReports } from "./server";

/**
 * The real SDK, started as the server starts it, with only the network
 * replaced. What's checked is the body of each request.
 */

const KEY = "https://0123456789abcdef0123456789abcdef@o0.ingest.example.com/1";
const COMMIT = "a1b2c3d4e5f60718293a4b5c6d7e8f9001122334";
const HEX_ID = expect.stringMatching(/^[0-9a-f]{32}$/);
const SDK = { name: "sentry.javascript.nextjs", version: Sentry.SDK_VERSION };

const STACK = [
  "    at loadBudget (/var/task/.next/server/chunks/ssr/features_budget_1a2b._.js:12:3456)",
  "    at async Page (/var/task/.next/server/chunks/ssr/[root-of-the-server]__0als6._.js:1:99)",
  "    at process.processTicksAndRejections (node:internal/process/task_queues:105:5)",
];

let sender: ReturnType<typeof fakeSender>;

function start(key: string | undefined = KEY): void {
  startServerReports(key, (options) => Sentry.createTransport(options, sender.send));
}

/** What Next passes to onRequestError, private values included. */
function crash(error: unknown, routePath = "/(app)/transactions/page"): void {
  reportRequestError(
    error,
    {
      path: PLANTED_PATH,
      method: "GET",
      headers: {
        cookie: "session=sample-session",
        "x-forwarded-for": "192.0.2.1",
        referer: `https://example.com${PLANTED_PATH}`,
        "user-agent": "Musterfrau",
      },
    },
    { routerKind: "App Router", routePath, routeType: "render" },
  );
}

/** Each request sent, once the SDK has nothing left to send. */
async function sent(): Promise<string[]> {
  await Sentry.flush(2000);
  return sender.bodies;
}

/** The events the SDK listens for on the process, and never stops listening for. */
const PROCESS_EVENTS = ["uncaughtException", "unhandledRejection"];
let listenersBefore: unknown[];

const processListeners = () => PROCESS_EVENTS.flatMap((name) => process.rawListeners(name));

beforeEach(() => {
  sender = fakeSender();
  listenersBefore = processListeners();
  // The build writes the commit into the code under this name.
  vi.stubEnv("_sentryRelease", COMMIT);
});

afterEach(async () => {
  await Sentry.getClient()?.close(2000);
  Sentry.getCurrentScope().setClient(undefined);
  for (const name of PROCESS_EVENTS) {
    for (const listener of process.rawListeners(name)) {
      if (!listenersBefore.includes(listener)) process.off(name, listener as () => void);
    }
  }
  vi.unstubAllEnvs();
});

describe("a server crash", () => {
  it("sends the allowed fields and nothing else", async () => {
    start();
    crash(plantedError("TypeError", STACK));

    const bodies = await sent();
    expect(bodies).toHaveLength(1);
    expect(linesOf(bodies[0])).toEqual([
      { event_id: HEX_ID, sent_at: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/), sdk: SDK },
      { type: "event" },
      {
        event_id: HEX_ID,
        timestamp: expect.any(Number),
        platform: "node",
        release: COMMIT,
        environment: "production",
        transaction: "/transactions",
        exception: {
          values: [
            {
              type: "TypeError",
              stacktrace: {
                frames: [
                  { filename: "other" },
                  {
                    filename: ".next/server/chunks/ssr/[root-of-the-server]__0als6._.js",
                    function: "Page",
                    lineno: 1,
                    colno: 99,
                  },
                  {
                    filename: ".next/server/chunks/ssr/features_budget_1a2b._.js",
                    function: "loadBudget",
                    lineno: 12,
                    colno: 3456,
                  },
                  // The message's own last line, which the SDK takes for a frame.
                  { filename: "other" },
                ],
              },
            },
          ],
        },
        sdk: { ...SDK, settings: { infer_ip: "never" } },
      },
    ]);
  });

  it.each(PLANTED)("never sends %s", async (value) => {
    start();
    Sentry.setUser({ id: value, email: value, ip_address: value });
    Sentry.setTag("row", value);
    Sentry.setExtra("row", value);
    Sentry.setContext("row", { value });
    crash(plantedError("TypeError", STACK));

    const [body] = await sent();
    // The time of the report can hold any four digits, and says nothing.
    const { timestamp, event_id, ...event } = linesOf(body)[2] as Record<string, unknown>;
    expect([typeof timestamp, typeof event_id]).toEqual(["number", "string"]);
    expect(JSON.stringify(event)).not.toContain(value);
  });

  it("names the app's own error code", async () => {
    start();
    crash(new BudgetError("entry-currency-mismatch"), "/(app)/budget/page");

    const [body] = await sent();
    expect(linesOf(body)[2]).toMatchObject({
      tags: { code: "entry-currency-mismatch" },
      transaction: "/budget",
      exception: { values: [{ type: "BudgetError" }] },
    });
  });

  // The layout and its page share one settings read, so Next passes on its failure for each.
  it("is sent once when the layout and the page fail on the same read", async () => {
    start();
    const failure = new DatabaseError("read-settings");
    crash(failure, "/(app)/budget/page");
    crash(failure, "/(app)/budget/page");

    const bodies = await sent();
    expect(bodies).toHaveLength(1);
    expect(linesOf(bodies[0])[2]).toMatchObject({ tags: { code: "read-settings" }, transaction: "/budget" });
  });

  it.each([
    ["text", PLANTED_MESSAGE],
    ["an object", { description: "SAMPLE REWE", amount: "12.50" }],
    ["an error named after a row", Object.assign(new Error("x"), { name: "SAMPLE REWE 12.50" })],
  ])("sends only a class of Error when %s is thrown", async (_name, thrown) => {
    start();
    crash(thrown);

    const [body] = await sent();
    expect(linesOf(body)[2]).toMatchObject({ exception: { values: [{ type: "Error" }] } });
    expect(body).not.toContain("SAMPLE");
    expect(withoutTimes(body)).not.toContain("12.50");
  });

  it("scrubs the SDK's report of its own failure, which skips beforeSend", async () => {
    start();
    let failed = false;
    Sentry.getClient()?.on("beforeSendEvent", () => {
      if (failed) return;
      failed = true;
      throw plantedError("TypeError", STACK);
    });
    crash(new Error("the first error"));

    const bodies = await sent();
    expect(bodies).toHaveLength(1);
    expect(linesOf(bodies[0])[2]).toMatchObject({
      transaction: "other",
      exception: { values: [{ type: "TypeError" }] },
    });
    for (const value of ["SAMPLE", "Musterfrau", "12.50"]) expect(withoutTimes(bodies[0])).not.toContain(value);
  });

  // The SDK's parser reads "(error: x)" as x, which joins the two halves of a
  // build path that a message holds apart.
  it("keeps nothing of a message line whose build path the SDK's parser joins up", async () => {
    start();
    crash(new Error("Row failed\n    at SAMPLE (/_ne(error: xt/static/a.js:12:50))"));

    const bodies = await sent();
    expect(bodies).toHaveLength(1);
    expect(bodies[0]).not.toContain("SAMPLE");
  });

  // The stack's text keeps the message it was written with, so a line of that one
  // could pass for a frame while the scrubber checks the new one.
  describe("whose message was replaced after its stack was written", () => {
    const replaced = (message: string) =>
      Object.assign(new Error(message), {
        stack: ["Error: x", "    at REWE (/a/.next/server/a.js:12:50)", ...STACK].join("\n"),
      });

    it("keeps its old text in this Node too, once the stack has been read", () => {
      const error = new Error("x\n    at REWE (/a/.next/server/a.js:12:50)");
      expect(error.stack).toContain("REWE");
      error.message = "The rows can't be read.";

      expect(error.stack).toContain("REWE");
    });

    it.each([
      ["replaced", replaced("The rows can't be read.")],
      ["cleared", replaced("")],
      ["replaced, on an error inside a thrown object", { failure: replaced("The rows can't be read.") }],
    ])("keeps nothing of the old message when it was %s", async (_name, thrown) => {
      start();
      crash(thrown);

      const bodies = await sent();
      expect(bodies).toHaveLength(1);
      expect(bodies[0]).not.toContain("REWE");
      expect(linesOf(bodies[0])[2]).toMatchObject({ exception: { values: [{ type: "Error" }] } });
    });

    it("keeps nothing of it in the SDK's report of its own failure either", async () => {
      start();
      let failed = false;
      Sentry.getClient()?.on("beforeSendEvent", () => {
        if (failed) return;
        failed = true;
        throw replaced("The rows can't be read.");
      });
      crash(new Error("the first error"));

      const bodies = await sent();
      expect(bodies).toHaveLength(1);
      expect(bodies[0]).not.toContain("REWE");
    });
  });

  it("keeps the frames of an app error whose stack was written before it named itself", async () => {
    start();
    const failure = new BudgetError("invalid-month");
    failure.stack = [`Error: ${failure.message}`, ...STACK].join("\n");
    crash(failure);

    const [body] = await sent();
    expect(linesOf(body)[2]).toMatchObject({
      exception: { values: [{ type: "BudgetError", stacktrace: { frames: [{}, { function: "Page" }, { function: "loadBudget" }] } }] },
    });
  });

  it("isn't sent at all when it can't be scrubbed", async () => {
    start();
    const unreadable = vi.fn(() => {
      throw new Error("can't be read");
    });
    Sentry.getClient()?.on("beforeEnvelope", (envelope) => {
      Object.defineProperty(envelope[1][0][1] as object, "event_id", { get: unreadable });
    });
    crash(new Error("SAMPLE REWE"));

    expect(await sent()).toEqual([]);
    expect(unreadable).toHaveBeenCalled();
  });
});

describe("everything that isn't an error", () => {
  it("sends nothing", async () => {
    start();
    const span = vi.fn();
    console.log("SAMPLE REWE");
    Sentry.addBreadcrumb({ message: "SAMPLE REWE" });
    Sentry.logger.info("SAMPLE REWE");
    Sentry.metrics.count("SAMPLE", 1);
    Sentry.startSpan({ name: "SAMPLE REWE" }, span);
    Sentry.captureCheckIn({ monitorSlug: "SAMPLE", status: "ok" });
    Sentry.captureFeedback({ message: "SAMPLE REWE" });
    Sentry.startSession();
    Sentry.captureSession();
    Sentry.endSession();

    expect(await sent()).toEqual([]);
    expect(span).toHaveBeenCalledOnce();
  });

  it("isn't sent along with an error either", async () => {
    start();
    console.log("SAMPLE REWE");
    Sentry.addBreadcrumb({ message: "SAMPLE REWE" });
    Sentry.getCurrentScope().addAttachment({ filename: "SAMPLE.csv", data: "SAMPLE REWE" });
    crash(new Error("x"));

    const bodies = await sent();
    expect(bodies).toHaveLength(1);
    expect(linesOf(bodies[0])).toHaveLength(3);
    expect(bodies[0]).not.toContain("SAMPLE");
    expect(bodies[0]).not.toContain("breadcrumbs");
  });

  it("stays unsent when Vercel has a setting that turns tracing on", async () => {
    vi.stubEnv("SENTRY_TRACES_SAMPLE_RATE", "1");
    start();
    Sentry.startSpan({ name: "SAMPLE REWE" }, () => {});

    expect(await sent()).toEqual([]);
  });
});

describe("an error nothing on the server caught", () => {
  it.each(PROCESS_EVENTS)("sends one scrubbed report on %s, and leaves the server running", async (name) => {
    const exit = vi.spyOn(process, "exit").mockImplementation((() => undefined) as never);
    // Next listens for both as well, so the SDK isn't the only one.
    const nexts = () => {};
    process.on(name, nexts);
    start();
    const added = process.rawListeners(name).filter((one) => !listenersBefore.includes(one) && one !== nexts);
    expect(added).toHaveLength(1);
    (added[0] as (error: unknown, promise?: unknown) => void)(plantedError("TypeError", STACK), Promise.resolve());

    const bodies = await sent();
    expect(bodies).toHaveLength(1);
    const { timestamp, event_id, ...event } = linesOf(bodies[0])[2] as Record<string, unknown>;
    expect([typeof timestamp, typeof event_id]).toEqual(["number", "string"]);
    expect(event).toMatchObject({ transaction: "other", exception: { values: [{ type: "TypeError" }] } });
    for (const value of PLANTED) expect(JSON.stringify(event)).not.toContain(value);
    expect(exit).not.toHaveBeenCalled();
  });
});

describe("without a key", () => {
  it.each([[undefined], [""]])("sends nothing for a key of %j, even with the SDK's own setting set", async (key) => {
    vi.stubEnv("SENTRY_DSN", KEY);
    startServerReports(key, (options) => Sentry.createTransport(options, sender.send));
    crash(plantedError("TypeError", STACK));

    expect(await sent()).toEqual([]);
    expect(Sentry.getClient()).toBeUndefined();
  });
});

describe("the app's own requests", () => {
  it("carry no tracing headers", async () => {
    const seen: IncomingHttpHeaders[] = [];
    const server = createServer((request, response) => {
      seen.push(request.headers);
      response.end();
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`;

    try {
      start();
      await fetch(url);
      await new Promise((resolve) => get(url, (response) => response.resume().on("end", resolve)));
    } finally {
      server.closeAllConnections();
      server.close();
    }

    expect(seen).toHaveLength(2);
    for (const headers of seen) {
      expect(Object.keys(headers)).not.toEqual(expect.arrayContaining(["sentry-trace"]));
      expect(headers).not.toHaveProperty("baggage");
      expect(headers).not.toHaveProperty("traceparent");
    }
  });
});
