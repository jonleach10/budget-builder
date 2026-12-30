import * as Sentry from "@sentry/nextjs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MoneyError } from "@/lib/money";
import { startBrowserReports } from "./browser";
import { sendRejection, sendUncaught, stubBrowserEvents } from "./__fixtures__/browserEvents";
import { fakeSender, linesOf, PLANTED, PLANTED_MESSAGE, PLANTED_PATH, plantedError } from "./__fixtures__/plantedError";
import { withoutTimes } from "./__fixtures__/withoutTimes";

// The build gives the browser this file. Here Node would pick the server's.
// @ts-expect-error -- The package ships no types for this file on its own.
vi.mock("@sentry/nextjs", () => import("../../node_modules/@sentry/nextjs/build/cjs/index.client.js"));

/**
 * The browser's half of the real SDK, started as the browser starts it, with
 * only the network and the page's address replaced. The sandbox flow
 * errorReports.spec.ts runs the same thing in a real browser.
 */

const KEY = "https://0123456789abcdef0123456789abcdef@o0.ingest.example.com/1";
const ORIGIN = "https://budget.example.com";
const SCRIPT = "_next/static/chunks/095313cz22zjz.js";

// As Safari writes a stack: no message, and a name before the address.
const SAFARI_STACK = [`saveRow@${ORIGIN}/${SCRIPT}:12:3456`, `@${ORIGIN}/${SCRIPT}:1:99`];
const CHROME_STACK = [`    at saveRow (${ORIGIN}/${SCRIPT}:12:3456)`, `    at ${ORIGIN}/${SCRIPT}:1:99`];

let sender: ReturnType<typeof fakeSender>;

function start(key: string | undefined = KEY): void {
  startBrowserReports(key, (options) => Sentry.createTransport(options, sender.send));
}

/** What the browser does with an error nothing caught. */
function uncaught(error: unknown, file = `${ORIGIN}/${SCRIPT}`): void {
  sendUncaught(error, file);
}

async function sent(): Promise<string[]> {
  await Sentry.flush(2000);
  return sender.bodies;
}

beforeEach(() => {
  sender = fakeSender();
  vi.stubGlobal("location", new URL(PLANTED_PATH, ORIGIN));
  stubBrowserEvents();
});

afterEach(async () => {
  await Sentry.close(2000);
  Sentry.getCurrentScope().setClient(undefined);
  vi.unstubAllGlobals();
});

describe("a browser crash", () => {
  it.each([
    ["Safari", SAFARI_STACK],
    ["Chrome", CHROME_STACK],
  ])("sends the allowed fields and nothing else, from %s", async (_name, stack) => {
    start();
    uncaught(plantedError("TypeError", stack));

    const bodies = await sent();
    expect(bodies).toHaveLength(1);
    const [header, item, event] = linesOf(bodies[0]) as Record<string, unknown>[];
    const { exception, ...rest } = event;
    const sdk = { name: "sentry.javascript.nextjs", version: Sentry.SDK_VERSION };

    expect(Object.keys(header).sort()).toEqual(["event_id", "sdk", "sent_at"]);
    expect(item).toEqual({ type: "event" });
    expect(rest).toEqual({
      event_id: header.event_id,
      timestamp: expect.any(Number),
      platform: "javascript",
      environment: "production",
      transaction: "/transactions",
      sdk: { ...sdk, settings: { infer_ip: "never" } },
    });
    const [{ type, stacktrace, ...others }] = (exception as { values: Record<string, unknown>[] }).values;
    expect([type, others]).toEqual(["TypeError", {}]);
    expect((stacktrace as { frames: unknown[] }).frames).toEqual(
      expect.arrayContaining([
        { filename: SCRIPT, lineno: 1, colno: 99 },
        { filename: SCRIPT, function: "saveRow", lineno: 12, colno: 3456 },
      ]),
    );
    for (const value of ["SAMPLE", "Musterfrau", "12.50", "DE0012", "example.com", "groceries", "month="]) {
      expect(withoutTimes(bodies[0])).not.toContain(value);
    }
  });

  it("keeps no frame of a Chrome stack when the message was replaced after the stack was written", async () => {
    start();
    const old = `Error: x\n    at REWE (${ORIGIN}/${SCRIPT}:12:50)`;
    uncaught(Object.assign(new Error("Replaced."), { stack: [old, ...CHROME_STACK].join("\n") }));

    const [body] = await sent();
    expect(linesOf(body)[2]).toMatchObject({ exception: { values: [{ type: "Error" }] } });
    expect(body).not.toContain("REWE");
    expect(body).not.toContain("frames");
  });

  it.each([
    ["kept its message", "x"],
    ["had its message replaced", "Replaced."],
  ])("is sent once when it repeats, for an error that %s", async (_name, message) => {
    start();
    for (let time = 0; time < 3; time += 1) {
      uncaught(Object.assign(new Error(message), { stack: ["Error: x", ...CHROME_STACK].join("\n") }));
    }

    expect(await sent()).toHaveLength(1);
  });

  // A real Safari stack: it holds no message, so a new one leaves nothing out of date.
  it("keeps the frames of a Safari stack, which holds no message", async () => {
    start();
    uncaught(Object.assign(new TypeError("Replaced."), { stack: SAFARI_STACK.join("\n") }));

    const [body] = await sent();
    expect(linesOf(body)[2]).toMatchObject({
      exception: {
        values: [
          {
            type: "TypeError",
            stacktrace: {
              frames: [
                { filename: SCRIPT, lineno: 1, colno: 99 },
                { filename: SCRIPT, function: "saveRow", lineno: 12, colno: 3456 },
              ],
            },
          },
        ],
      },
    });
  });

  it("keeps nothing of the page's address when the browser gives it as the file", async () => {
    start();
    uncaught(PLANTED_MESSAGE, `${ORIGIN}${PLANTED_PATH}`);

    const [body] = await sent();
    expect(linesOf(body)[2]).toMatchObject({
      exception: { values: [{ type: "Error", stacktrace: { frames: [{ filename: "other" }] } }] },
    });
    for (const value of PLANTED.filter((planted) => /\D/.test(planted))) expect(withoutTimes(body)).not.toContain(value);
  });

  it("reports a rejected promise by its class and code", async () => {
    start();
    sendRejection(new MoneyError("malformed"));

    const [body] = await sent();
    expect(linesOf(body)[2]).toMatchObject({
      tags: { code: "malformed" },
      exception: { values: [{ type: "MoneyError" }] },
    });
  });
});

describe("everything that isn't an error", () => {
  it("sends nothing", async () => {
    start();
    console.log("SAMPLE REWE");
    Sentry.addBreadcrumb({ message: "SAMPLE REWE" });
    Sentry.logger.info("SAMPLE REWE");
    Sentry.metrics.count("SAMPLE", 1);
    Sentry.startSpan({ name: "SAMPLE REWE" }, () => {});
    Sentry.startSession();
    Sentry.captureSession();

    expect(await sent()).toEqual([]);
  });
});

describe("the page's own requests", () => {
  it("carry no tracing headers", async () => {
    const seen: unknown[][] = [];
    const browserFetch = async (...args: unknown[]) => {
      seen.push(args);
      return new Response();
    };
    vi.stubGlobal("fetch", browserFetch);
    start();
    await fetch(`${ORIGIN}/budget`, { headers: { accept: "text/html" } });
    await fetch("/budget");

    expect(seen).toEqual([[`${ORIGIN}/budget`, { headers: { accept: "text/html" } }], ["/budget"]]);
    // The SDK adds its headers by putting its own function in place of this one.
    expect(globalThis.fetch).toBe(browserFetch);
  });
});

describe("without a key", () => {
  it.each([[undefined], [""]])("sends nothing for a key of %j", async (key) => {
    startBrowserReports(key, (options) => Sentry.createTransport(options, sender.send));
    uncaught(plantedError("TypeError", SAFARI_STACK));

    expect(await sent()).toEqual([]);
    expect(Sentry.getClient()).toBeUndefined();
  });
});
