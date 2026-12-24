import * as Sentry from "@sentry/nextjs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { StatementError } from "@/features/import/errors";
import { FxError } from "@/features/fx/errors";
import { DatabaseError } from "@/lib/databaseError";
import { MoneyError } from "@/lib/money";
import { ReadRowsError } from "@/lib/readAllRows";
import { fakeSender, linesOf, PLANTED, plantedError } from "./__fixtures__/plantedError";
import { reportFrom } from "./report";
import { startServerReports } from "./server";

/**
 * The real reporter and the real SDK, with only the network replaced. What's
 * checked is the body of each request.
 */

const KEY = "https://0123456789abcdef0123456789abcdef@o0.ingest.example.com/1";

/** What `after` was given, which Next runs once the reply is out. */
const afterReply = vi.hoisted(() => [] as (() => Promise<void>)[]);
vi.mock("next/server", () => ({
  after: (task: () => Promise<void>) => afterReply.push(task),
}));

const STACK = ["    at store (/var/task/.next/server/chunks/ssr/features_import_1a2b._.js:12:3456)"];

let sender: ReturnType<typeof fakeSender>;
let listenersBefore: unknown[];
const PROCESS_EVENTS = ["uncaughtException", "unhandledRejection"];

beforeEach(() => {
  afterReply.length = 0;
  sender = fakeSender();
  listenersBefore = PROCESS_EVENTS.flatMap((name) => process.rawListeners(name));
  vi.stubEnv("NEXT_PUBLIC_SENTRY_DSN", KEY);
  startServerReports(KEY, (options) => Sentry.createTransport(options, sender.send));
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

async function replySent(): Promise<void> {
  for (const task of afterReply.splice(0)) await task();
}

describe("reportFrom", () => {
  it.each([
    [new DatabaseError("import-transactions"), "DatabaseError", "import-transactions"],
    [new ReadRowsError("read-rules"), "ReadRowsError", "read-rules"],
    [new FxError("request-failed"), "FxError", "request-failed"],
    [new MoneyError("out-of-range"), "MoneyError", "out-of-range"],
  ])("sends one report of %s with its class, code and screen", async (failure, type, code) => {
    reportFrom("/import")(failure);
    await replySent();

    expect(sender.bodies).toHaveLength(1);
    expect(linesOf(sender.bodies[0])[2]).toMatchObject({
      platform: "node",
      transaction: "/import",
      tags: { code },
      exception: { values: [{ type }] },
    });
  });

  it("sends nothing for a failure the owner can put right", async () => {
    reportFrom("/import")(new StatementError("balance-mismatch", 12));

    expect(afterReply).toEqual([]);
    await replySent();
    expect(sender.bodies).toEqual([]);
  });

  it("waits for the reply before it sends, and has sent it when it's done", async () => {
    reportFrom("/import")(new DatabaseError("import-transactions"));

    expect(sender.bodies).toEqual([]);
    await afterReply[0]();
    expect(sender.bodies).toHaveLength(1);
  });

  it("sends nothing private from an error nobody expected", async () => {
    reportFrom("/import")(plantedError("TypeError", STACK));
    await replySent();

    const { timestamp, event_id, ...event } = linesOf(sender.bodies[0])[2] as Record<string, unknown>;
    expect([typeof timestamp, typeof event_id]).toEqual(["number", "string"]);
    expect(event).toMatchObject({ transaction: "/import", exception: { values: [{ type: "TypeError" }] } });
    for (const value of PLANTED) expect(JSON.stringify(event), value).not.toContain(value);
  });

  it.each([[undefined], [""]])("does nothing with a key of %j", async (key) => {
    vi.stubEnv("NEXT_PUBLIC_SENTRY_DSN", key);

    reportFrom("/import")(new DatabaseError("import-transactions"));

    expect(afterReply).toEqual([]);
    expect(sender.bodies).toEqual([]);
  });
});
