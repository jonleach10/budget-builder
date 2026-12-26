import type { SupabaseClient } from "@supabase/supabase-js";
import * as Sentry from "@sentry/nextjs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { startBrowserReports } from "@/features/monitoring/browser";
import { reportInBrowser } from "@/features/monitoring/reportInBrowser";
import { sendUncaught, stubBrowserEvents } from "@/features/monitoring/__fixtures__/browserEvents";
import { fakeSender, linesOf, PLANTED, plantedError } from "@/features/monitoring/__fixtures__/plantedError";
import { downloadBackup } from "./downloadBackup";
import { makeBackup } from "./makeBackup";

// The build gives the browser this file. Here Node would pick the server's.
// @ts-expect-error -- The package ships no types for this file on its own.
vi.mock("@sentry/nextjs", () => import("../../node_modules/@sentry/nextjs/build/cjs/index.client.js"));

/**
 * The three places Back Up hands over an error it caught, which can be anything.
 * Each error here quotes made-up bank text, and what's checked is the body of the
 * request, through the browser's half of the real SDK.
 */

const KEY = "https://0123456789abcdef0123456789abcdef@o0.ingest.example.com/1";
const SCRIPT = "_next/static/chunks/095313cz22zjz.js";
const FILE = { name: "backup.zip", bytes: new Uint8Array([1]) };

let sender: ReturnType<typeof fakeSender>;

const planted = () => plantedError("TypeError", [`    at backUp (https://budget.example.com/${SCRIPT}:12:3456)`]);

beforeEach(() => {
  sender = fakeSender();
  vi.stubEnv("NEXT_PUBLIC_SENTRY_DSN", KEY);
  vi.stubGlobal("location", new URL("https://budget.example.com/settings"));
  stubBrowserEvents();
  // As a browser does it: the page gets an event for the error.
  vi.stubGlobal("reportError", (error: Error) => sendUncaught(error, `https://budget.example.com/${SCRIPT}`));
  startBrowserReports(KEY, (options) => Sentry.createTransport(options, sender.send));
});

afterEach(async () => {
  await Sentry.close(2000);
  Sentry.getCurrentScope().setClient(undefined);
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

const FAILURES: [string, () => Promise<unknown>][] = [
  [
    "a read that throws",
    () =>
      makeBackup(
        { from: () => { throw planted(); } } as unknown as SupabaseClient,
        new Date(),
        reportInBrowser,
      ),
  ],
  [
    "code that can't be loaded",
    () => downloadBackup({ load: () => Promise.reject(planted()), save: () => {}, report: reportInBrowser }),
  ],
  [
    "a file the browser won't take",
    () =>
      downloadBackup({
        load: async () => async () => ({ ok: true, file: FILE }),
        save: () => { throw planted(); },
        report: reportInBrowser,
      }),
  ],
];

describe("Back Up's report of an error nobody expected", () => {
  it.each(FAILURES)("holds none of its text, for %s", async (_what, fail) => {
    expect(JSON.stringify(await fail())).not.toContain("SAMPLE");

    await Sentry.flush(2000);
    expect(sender.bodies).toHaveLength(1);
    const { timestamp, event_id, ...event } = linesOf(sender.bodies[0])[2] as Record<string, unknown>;
    expect([typeof timestamp, typeof event_id]).toEqual(["number", "string"]);
    expect(event).toMatchObject({
      platform: "javascript",
      transaction: "/settings",
      exception: { values: [{ type: "TypeError" }] },
    });
    for (const value of PLANTED) expect(JSON.stringify(event), value).not.toContain(value);
  });
});
