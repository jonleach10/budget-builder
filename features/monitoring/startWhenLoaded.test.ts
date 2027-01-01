import * as Sentry from "@sentry/nextjs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MoneyError } from "@/lib/money";
import { startBrowserReports } from "./browser";
import { sendRejection, sendUncaught, stubBrowserEvents } from "./__fixtures__/browserEvents";
import { fakeSender, linesOf, PLANTED, PLANTED_PATH, plantedError } from "./__fixtures__/plantedError";
import { withoutTimes } from "./__fixtures__/withoutTimes";
import { startReportsWhenLoaded } from "./startWhenLoaded";

// @ts-expect-error -- As in browser.test.ts: the build gives the browser this file, and it has no types of its own.
vi.mock("@sentry/nextjs", () => import("../../node_modules/@sentry/nextjs/build/cjs/index.client.js"));

/**
 * A crash before Sentry's code is here. The SDK is the real one, as in browser.test.ts.
 * `arrive` and `fail` say when its download ends, and the page loads when a test says so.
 */

const KEY = "https://0123456789abcdef0123456789abcdef@o0.ingest.example.com/1";
const ORIGIN = "https://budget.example.com";
const SCRIPT = "_next/static/chunks/095313cz22zjz.js";
const STACK = [`    at saveRow (${ORIGIN}/${SCRIPT}:12:3456)`];

let sender: ReturnType<typeof fakeSender>;
let downloads: PromiseWithResolvers<void>[];

/** Starts as the app does, on a page that hasn't loaded yet unless it says so. */
function start({ key = KEY, readyState = "loading" }: { key?: string; readyState?: string } = {}): void {
  vi.stubGlobal("document", { readyState });
  startReportsWhenLoaded(key, async () => {
    const download = Promise.withResolvers<void>();
    downloads.push(download);
    await download.promise;
    return {
      startBrowserReports: (...[givenKey, , routes]: Parameters<typeof startBrowserReports>) =>
        startBrowserReports(givenKey, (options) => Sentry.createTransport(options, sender.send), routes),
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

async function sent(): Promise<Record<string, unknown>[]> {
  // The SDK waits on a timer of its own here.
  vi.useRealTimers();
  await Sentry.flush(2000);
  return sender.bodies.map((body) => linesOf(body)[2] as Record<string, unknown>);
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout"] });
  sender = fakeSender();
  downloads = [];
  goTo(PLANTED_PATH);
  stubBrowserEvents();
});

afterEach(async () => {
  vi.useRealTimers();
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
    expect(await sent()).toEqual([]);

    await arrive();
    const [event, ...others] = await sent();
    expect(others).toEqual([]);
    expect(event).toMatchObject({
      platform: "javascript",
      transaction: "/transactions",
      exception: { values: [{ type: "TypeError" }] },
    });
    const body = withoutTimes(sender.bodies[0]);
    for (const value of PLANTED.filter((planted) => /\D/.test(planted))) expect(body).not.toContain(value);
  });

  it("gives the same report as one after it", async () => {
    start();
    uncaught(Object.assign(new TypeError("x"), { stack: ["TypeError: x", ...STACK].join("\n") }));
    await arrive();
    const [early] = await sent();
    // Another error between them, or the SDK takes the second for a repeat.
    uncaught(new RangeError("y"));
    uncaught(Object.assign(new TypeError("x"), { stack: ["TypeError: x", ...STACK].join("\n") }));
    const late = (await sent()).at(-1);

    const same = (event: Record<string, unknown> | undefined) => ({ ...event, event_id: "", timestamp: 0 });
    expect(early.exception).toHaveProperty(["values", "0", "stacktrace", "frames", "0", "filename"], SCRIPT);
    expect(same(late)).toEqual(same(early));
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

  it("names the page it happened on, not the one that's open by then", async () => {
    start();
    uncaught(new RangeError("SAMPLE"));
    goTo("/budget?view=us");
    await arrive();
    uncaught(new TypeError("SAMPLE"));

    expect((await sent()).map(({ transaction }) => transaction)).toEqual(["/transactions", "/budget"]);
  });

  it("isn't told twice to anything else that listens, and a redirect Next handled isn't told again", async () => {
    start();
    // Next sends the browser on, and stops the error there. Sentry leaves those out as well.
    const redirect = Object.assign(new Error("NEXT_REDIRECT"), { digest: "NEXT_REDIRECT;replace;/login;307;" });
    const nextHandles = vi.fn((event: Event) => event.preventDefault());
    globalThis.addEventListener("error", nextHandles, { once: true });
    sendUncaught(redirect, `${ORIGIN}/${SCRIPT}`);
    const heardAgain = vi.fn();
    globalThis.addEventListener("error", heardAgain);
    await arrive();
    globalThis.removeEventListener("error", heardAgain);

    expect(nextHandles).toHaveBeenCalledOnce();
    expect(heardAgain).not.toHaveBeenCalled();
    expect(await sent()).toEqual([]);
  });
});

describe("when Sentry's code can't be downloaded", () => {
  it("keeps the crash and tries again, and waits longer each time", async () => {
    start();
    uncaught(new RangeError("SAMPLE"));
    await fail();
    vi.advanceTimersByTime(4_999);
    expect(downloads).toHaveLength(1);
    vi.advanceTimersByTime(1);
    expect(downloads).toHaveLength(2);

    await fail();
    vi.advanceTimersByTime(9_999);
    expect(downloads).toHaveLength(2);
    vi.advanceTimersByTime(1);
    expect(downloads).toHaveLength(3);

    await arrive();
    expect(await sent()).toMatchObject([{ exception: { values: [{ type: "RangeError" }] } }]);
  });

  it("tries again at once after another crash, and reports both once", async () => {
    start();
    uncaught(new RangeError("SAMPLE"));
    await fail();
    uncaught(new TypeError("SAMPLE"));
    expect(downloads).toHaveLength(2);
    await arrive();
    vi.advanceTimersByTime(60_000);

    expect(downloads).toHaveLength(2);
    expect(await sent()).toHaveLength(2);
  });

  it("holds the first 50 crashes, so one that repeats for ever can't fill the memory", async () => {
    start();
    for (let index = 0; index < 60; index += 1) uncaught(Object.assign(new Error("SAMPLE"), { name: `E${index}x` }));
    await arrive();

    const names = (await sent()).map(({ exception }) => (exception as { values: { type: string }[] }).values[0].type);
    expect(names).toHaveLength(50);
    expect([names[0], names[49]]).toEqual(["E0x", "E49x"]);
  });
});
