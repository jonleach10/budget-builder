import * as Sentry from "@sentry/nextjs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MoneyError } from "@/lib/money";
import { startBrowserReports } from "./browser";
import { sendRejection, sendUncaught, stubBrowserEvents } from "./__fixtures__/browserEvents";
import { linesOf, PLANTED, PLANTED_PATH, plantedError } from "./__fixtures__/plantedError";
import { withoutTimes } from "./__fixtures__/withoutTimes";
import { startReportsWhenLoaded } from "./startWhenLoaded";

// @ts-expect-error -- As in browser.test.ts: the build gives the browser this file, and it has no types of its own.
vi.mock("@sentry/nextjs", () => import("../../node_modules/@sentry/nextjs/build/cjs/index.client.js"));

/**
 * A crash before Sentry's code is here. The SDK and its sender are the real ones, and only
 * the network is replaced, so a report the sender would drop is missing here too. `arrive`
 * and `fail` say when the code's download ends, and the page loads when a test says so.
 */

const KEY = "https://0123456789abcdef0123456789abcdef@o0.ingest.example.com/1";
const ORIGIN = "https://budget.example.com";
const SCRIPT = "_next/static/chunks/095313cz22zjz.js";
const STACK = [`    at saveRow (${ORIGIN}/${SCRIPT}:12:3456)`];
const NOON = Date.UTC(2027, 0, 1, 12);

let bodies: string[];
let downloads: PromiseWithResolvers<void>[];
const stackLines = Error.stackTraceLimit;

const network: typeof fetch = async (_address, request) => {
  bodies.push(request?.body as string);
  return new Response();
};

/** Starts as the app does, on a page that hasn't loaded yet unless it says so. */
function start({ key = KEY, readyState = "loading" }: { key?: string; readyState?: string } = {}): void {
  vi.stubGlobal("document", { readyState });
  startReportsWhenLoaded(key, async () => {
    const download = Promise.withResolvers<void>();
    downloads.push(download);
    await download.promise;
    return {
      startBrowserReports: (...[givenKey, , heldCrash]: Parameters<typeof startBrowserReports>) =>
        startBrowserReports(givenKey, (options) => Sentry.makeFetchTransport(options, network), heldCrash),
    };
  });
}

const pageLoads = () => globalThis.dispatchEvent(new Event("load"));
const settled = () => new Promise<void>((resolve) => setImmediate(resolve));

async function arrive(): Promise<void> {
  downloads.at(-1)?.resolve();
  await settled();
}

async function fail(): Promise<void> {
  downloads.at(-1)?.reject(new TypeError("Failed to load chunk"));
  await settled();
}

const uncaught = (error: unknown) => sendUncaught(error, `${ORIGIN}/${SCRIPT}`);
const goTo = (path: string) => vi.stubGlobal("location", new URL(path, ORIGIN));

type Report = Record<string, unknown> & {
  exception: { values: { type: string; stacktrace?: { frames: unknown[] } }[] };
};

async function sent(): Promise<Report[]> {
  // The SDK waits on a timer of its own here.
  vi.useRealTimers();
  await Sentry.flush(2000);
  return bodies.map((body) => linesOf(body)[2] as Report);
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"], now: NOON });
  bodies = [];
  downloads = [];
  goTo(PLANTED_PATH);
  stubBrowserEvents();
});

afterEach(async () => {
  vi.useRealTimers();
  Error.stackTraceLimit = stackLines;
  // Every test shares the page's listeners, and one that never started still has its own.
  for (const { resolve } of downloads) resolve();
  await settled();
  await Sentry.close(2000);
  Sentry.getCurrentScope().setClient(undefined);
  vi.unstubAllGlobals();
});

describe("when Sentry's code is asked for", () => {
  it("waits for the page to load, and asks once", () => {
    start();
    expect(downloads).toHaveLength(0);

    pageLoads();
    pageLoads();
    expect(downloads).toHaveLength(1);
  });

  it("asks at once on a page that has loaded already", () => {
    start({ readyState: "complete" });
    expect(downloads).toHaveLength(1);
  });

  it("doesn't wait for the page after a crash", () => {
    start();
    uncaught(new Error("SAMPLE"));
    expect(downloads).toHaveLength(1);

    pageLoads();
    expect(downloads).toHaveLength(1);
  });

  it("never asks without a key, and holds nothing", async () => {
    start({ key: "", readyState: "complete" });
    uncaught(new Error("SAMPLE"));
    pageLoads();
    await settled();

    expect(downloads).toHaveLength(0);
    expect(Sentry.getClient()).toBeUndefined();
  });
});

describe("a crash before Sentry's code is here", () => {
  it("is reported once it is, with the allowed fields and no private text", async () => {
    start();
    uncaught(plantedError("TypeError", STACK));
    expect(bodies).toEqual([]);

    await arrive();
    const [event, ...others] = await sent();
    expect(others).toEqual([]);
    expect(event).toMatchObject({
      platform: "javascript",
      transaction: "/transactions",
      exception: { values: [{ type: "TypeError" }] },
    });
    const body = withoutTimes(bodies[0]);
    for (const value of PLANTED.filter((planted) => /\D/.test(planted))) expect(body).not.toContain(value);
  });

  it("gives the same report as one after it", async () => {
    start();
    uncaught(Object.assign(new TypeError("x"), { stack: ["TypeError: x", ...STACK].join("\n") }));
    await arrive();
    // Another error between them, or the SDK takes the second for a repeat.
    uncaught(new RangeError("y"));
    uncaught(Object.assign(new TypeError("x"), { stack: ["TypeError: x", ...STACK].join("\n") }));
    const [early, , late] = await sent();

    expect(early.exception).toHaveProperty(["values", "0", "stacktrace", "frames", "0", "filename"], SCRIPT);
    expect({ ...late, event_id: "" }).toEqual({ ...early, event_id: "" });
  });

  it("keeps the order, and a rejected promise's class and code", async () => {
    start();
    uncaught(new RangeError("SAMPLE"));
    sendRejection(new MoneyError("malformed"));
    await arrive();

    expect(await sent()).toMatchObject([
      { exception: { values: [{ type: "RangeError" }] } },
      { tags: { code: "malformed" }, exception: { values: [{ type: "MoneyError" }] } },
    ]);
  });

  it("is reported with its own route and time, and one after it with the ones of then", async () => {
    start();
    uncaught(new RangeError("SAMPLE"));
    goTo("/budget?view=us");
    vi.setSystemTime(NOON + 300_000);
    await arrive();
    uncaught(new TypeError("SAMPLE"));

    expect((await sent()).map(({ transaction, timestamp }) => [transaction, timestamp])).toEqual([
      ["/transactions", NOON / 1000],
      ["/budget", NOON / 1000 + 300],
    ]);
  });

  // What the browser gives for a script of another address, whatever it threw.
  it("keeps its route to itself when nothing says what was thrown", async () => {
    start();
    uncaught(null);
    goTo("/import");
    uncaught(new RangeError("SAMPLE"));
    goTo("/budget");
    uncaught(null);
    await arrive();
    goTo("/rules");
    uncaught(new TypeError("SAMPLE"));
    uncaught(null);

    expect((await sent()).map(({ transaction }) => transaction)).toEqual([
      "/transactions",
      "/import",
      "/budget",
      "/rules",
      "/rules",
    ]);
  });

  it("has more of its stack than the 10 lines Chrome keeps by itself", async () => {
    Error.stackTraceLimit = 10;
    start();
    const crashBelow = (calls: number): Error => (calls === 0 ? new Error("SAMPLE") : crashBelow(calls - 1));
    uncaught(crashBelow(30));
    await arrive();

    const [{ exception }] = await sent();
    expect(exception.values[0].stacktrace?.frames.length).toBeGreaterThan(30);
  });

  it("isn't told again when it's a redirect that Next has handled", async () => {
    start();
    // Next sends the browser on, and stops the error there. Sentry leaves those out as well.
    const redirect = Object.assign(new Error("NEXT_REDIRECT"), { digest: "NEXT_REDIRECT;replace;/login;307;" });
    const nextHandles = vi.fn((event: Event) => event.preventDefault());
    globalThis.addEventListener("error", nextHandles, { once: true });
    uncaught(redirect);
    const heardAgain = vi.fn();
    globalThis.addEventListener("error", heardAgain);
    await arrive();
    globalThis.removeEventListener("error", heardAgain);

    expect(nextHandles).toHaveBeenCalledOnce();
    expect(heardAgain).not.toHaveBeenCalled();
    expect(await sent()).toEqual([]);
  });

  it("is sent if it was held: the first 40, which is all the SDK takes at once", async () => {
    start();
    for (let index = 0; index < 60; index += 1) uncaught(Object.assign(new Error("SAMPLE"), { name: `E${index}x` }));
    const toldAgain = vi.fn();
    globalThis.addEventListener("error", toldAgain);
    await arrive();
    globalThis.removeEventListener("error", toldAgain);

    const names = (await sent()).map(({ exception }) => exception.values[0].type);
    expect(toldAgain).toHaveBeenCalledTimes(names.length);
    expect(names).toEqual(Array.from({ length: 40 }, (_, index) => `E${index}x`));
  });
});

describe("when Sentry's code can't be downloaded", () => {
  /** Waits for the next try, and gives how long that took. */
  function waitForNextTry(): number {
    const tries = downloads.length;
    const from = Date.now();
    while (downloads.length === tries && Date.now() - from < 120_000) vi.advanceTimersByTime(1_000);
    return Date.now() - from;
  }

  it("keeps the crashes and tries again by itself, and reports each once", async () => {
    start();
    uncaught(new RangeError("SAMPLE"));
    await fail();
    expect(waitForNextTry()).toBe(5_000);
    uncaught(new TypeError("SAMPLE"));
    await arrive();
    vi.advanceTimersByTime(600_000);

    expect(downloads).toHaveLength(2);
    expect((await sent()).map(({ exception }) => exception.values[0].type)).toEqual(["RangeError", "TypeError"]);
  });

  it("waits longer each time and a minute at most, on a page that stays offline and keeps crashing", async () => {
    start({ readyState: "complete" });
    const waits: number[] = [];
    for (let failures = 1; failures <= 40; failures += 1) {
      await fail();
      // None of these asks by itself, or starts a second wait.
      for (const crash of ["a", "b", "c"]) uncaught(new Error(`SAMPLE ${crash}`));
      expect(downloads).toHaveLength(failures);
      expect(vi.getTimerCount()).toBe(1);
      waits.push(waitForNextTry());
    }

    expect(waits).toEqual([5_000, 10_000, 20_000, 40_000, ...Array<number>(36).fill(60_000)]);
  });
});
