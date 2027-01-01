import * as Sentry from "@sentry/nextjs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { addAccountAction } from "@/features/accounts/accountActions";
import { serverClient } from "@/features/auth/requireSession";
import { orNull } from "@/features/budget/readScreens";
import { acceptGroupAction, sortByRuleAction, undoRuleSortAction } from "@/features/review/actions";
import { loadRulesScreen } from "@/features/rules/loadRulesScreen";
import { replyingClient } from "@/lib/__fixtures__/replyingClient";
import { ReadRowsError } from "@/lib/readAllRows";
import { fakeSender, linesOf, PLANTED, PLANTED_MESSAGE, plantedError } from "./__fixtures__/plantedError";
import { reportFrom } from "./report";
import { startServerReports } from "./server";

/**
 * Every place on the server that hands over an error it caught, rather than one
 * it made from a fixed name. Each error here quotes made-up bank text, and what's
 * checked is the body of the request, through the real reporter and the real SDK.
 * Back Up's three places, in the browser, are in backupReports.test.ts.
 */

const KEY = "https://0123456789abcdef0123456789abcdef@o0.ingest.example.com/1";
const STACK = ["    at store (/var/task/.next/server/chunks/ssr/features_import_1a2b._.js:12:3456)"];
const ROW = "11111111-2222-4333-8444-555555555555";

const afterReply = vi.hoisted(() => [] as (() => Promise<void>)[]);
vi.mock("next/server", () => ({
  after: (task: () => Promise<void>) => afterReply.push(task),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/features/auth/requireSession", () => ({
  requireSession: vi.fn(),
  serverClient: vi.fn(),
}));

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

/** A failed read whose text was somehow given a row's. */
function plantedRead(): ReadRowsError {
  return Object.assign(new ReadRowsError("read-share-rows"), {
    message: PLANTED_MESSAGE,
    stack: [`Error: ${PLANTED_MESSAGE}`, ...STACK].join("\n"),
    row: { description: "SAMPLE REWE" },
  });
}

/** Writes and the rules work, and every other read rejects with what `thrown` gives. */
function clientThrowing(thrown: () => Error) {
  const answer = (data: unknown) => replyingClient({ data }).from("transactions");
  const rejected: unknown = new Proxy(
    {},
    {
      get: (_target, name) =>
        name === "then"
          ? (onDone: () => unknown, onFailed: () => unknown) => Promise.reject(thrown()).then(onDone, onFailed)
          : () => rejected,
    },
  );
  return {
    from: (table: string) => ({
      select: () => (table === "rules" || table === "categories" ? answer([]) : rejected),
      update: () => answer([{ id: ROW, type: "income" }]),
    }),
  } as unknown as Awaited<ReturnType<typeof serverClient>>;
}

const UNDO = { ruleId: "rule-1", created: true, type: "income", categoryId: null } as const;

type Case = [where: string, fail: () => Promise<unknown>, route: string, type: string, code: string | undefined];

const CASES: Case[] = [
  [
    "a screen that can't be built",
    () => orNull(() => Promise.reject(plantedRead()), reportFrom("/budget")),
    "/budget",
    "ReadRowsError",
    "read-share-rows",
  ],
  [
    "the Rules share",
    () => loadRulesScreen(clientThrowing(plantedRead), "2026-11", "us-only"),
    "/rules",
    "ReadRowsError",
    "read-share-rows",
  ],
  ["the offer after an accept", () => acceptGroupAction([ROW], { type: "income" }), "/review", "TypeError", undefined],
  ["the rows a rule's sort reads", () => sortByRuleAction("rule-1", false), "/review", "TypeError", undefined],
  [
    "the rows an undo reads",
    () => undoRuleSortAction({ ...UNDO, fromNoType: [ROW], fromSpending: [] }),
    "/review",
    "TypeError",
    undefined,
  ],
  [
    "the countries an added account needs",
    () => addAccountAction({ kind: "chase-checking", name: "Checking", lastFour: "1234" }),
    "/accounts",
    "TypeError",
    undefined,
  ],
];

describe("the report of an error that was caught and handed over", () => {
  it.each(CASES)("holds none of its text, from %s", async (_where, fail, route, type, code) => {
    vi.mocked(serverClient).mockResolvedValue(clientThrowing(() => plantedError("TypeError", STACK)));

    // The owner isn't told it either.
    expect(JSON.stringify(await fail())).not.toContain("SAMPLE");

    for (const task of afterReply.splice(0)) await task();
    expect(sender.bodies).toHaveLength(1);
    const { timestamp, event_id, ...event } = linesOf(sender.bodies[0])[2] as Record<string, unknown>;
    expect([typeof timestamp, typeof event_id]).toEqual(["number", "string"]);
    expect(event).toMatchObject({ transaction: route, exception: { values: [{ type }] } });
    expect((event.tags as { code?: string } | undefined)?.code).toBe(code);
    for (const value of PLANTED) expect(JSON.stringify(event), value).not.toContain(value);
  });
});
