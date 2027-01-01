import { revalidatePath } from "next/cache";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { requireSession, serverClient } from "@/features/auth/requireSession";
import { REFUSED, replyingClient } from "@/lib/__fixtures__/replyingClient";
import * as actions from "./actions";

vi.mock("@/features/auth/requireSession", () => ({
  requireSession: vi.fn(),
  serverClient: vi.fn(),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/features/monitoring/report", () => import("@/features/monitoring/__fixtures__/reportsByRoute"));

const id = (last: string) => `00000000-0000-4000-8000-0000000000${last}`;
const SHOWN = { id: id("e1"), on: "2026-10-01", amountMinor: 985_000 };
const BALANCE = { on: "2026-10-31", amountMinor: 990_000 };

const ACTIONS: Record<keyof typeof actions, () => Promise<unknown>> = {
  enterBalanceAction: () =>
    actions.enterBalanceAction({ accountId: id("a1"), balance: BALANCE, replaces: null }),
  correctBalanceAction: () => actions.correctBalanceAction(SHOWN, BALANCE),
  deleteBalanceAction: () => actions.deleteBalanceAction(SHOWN),
};

const useReply = (reply: Parameters<typeof replyingClient>[0]) =>
  vi
    .mocked(serverClient)
    .mockResolvedValue(replyingClient(reply) as Awaited<ReturnType<typeof serverClient>>);

beforeEach(() => {
  vi.mocked(requireSession).mockReset();
  vi.mocked(serverClient).mockReset();
  vi.mocked(revalidatePath).mockReset();
  useReply(REFUSED);
});

afterEach(() => {
  vi.useRealTimers();
});

describe.each(Object.entries(ACTIONS))("%s", (_name, act) => {
  it("checks the session before it reaches the database", async () => {
    const loggedOut = new Error("redirected to log in");
    vi.mocked(requireSession).mockRejectedValue(loggedOut);

    await expect(act()).rejects.toBe(loggedOut);
    expect(serverClient).not.toHaveBeenCalled();
  });

  it("refreshes Settings and the Overview, even after a refused save", async () => {
    expect(await act()).toMatchObject({ ok: false });
    expect(vi.mocked(revalidatePath).mock.calls.map(([path]) => path).sort()).toEqual(["/", "/settings"]);
  });
});

it("takes the day after the server's, which can be the owner's today, and none later", async () => {
  vi.useFakeTimers({ now: new Date("2026-11-08T23:30:00Z"), toFake: ["Date"] });
  // The day already holds what's sent, so nothing is written.
  useReply({ data: [{ id: id("e1"), balance_on: "2026-11-09", amount_minor: 1 }] });
  const enter = (on: string) =>
    actions.enterBalanceAction({ accountId: id("a1"), balance: { on, amountMinor: 1 }, replaces: null });

  expect(await enter("2026-11-09")).toEqual({ ok: true });
  expect(await enter("2026-11-10")).toMatchObject({ ok: false });
});
