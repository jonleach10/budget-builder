import { revalidatePath } from "next/cache";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { requireSession, serverClient } from "@/features/auth/requireSession";
import { expectReports } from "@/features/monitoring/__fixtures__/expectReports";
import { takeReports } from "@/features/monitoring/__fixtures__/reportsByRoute";
import { REFUSED, replyingClient, type CannedReply } from "@/lib/__fixtures__/replyingClient";
import * as reviewActions from "./actions";

vi.mock("@/features/monitoring/report", () => import("@/features/monitoring/__fixtures__/reportsByRoute"));

vi.mock("@/features/auth/requireSession", () => ({
  requireSession: vi.fn(),
  serverClient: vi.fn(),
}));

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const ACTIONS = Object.entries(reviewActions);

const REDIRECT = new Error("redirected to log in");

/** A client whose reads and writes match no rows, so each action stops at "changed". */
function clientWithNoRows() {
  const reply = { data: [], error: null };
  const query = {
    update: () => query,
    in: () => query,
    is: () => query,
    eq: () => query,
    or: () => query,
    select: () => query,
    then: (onDone: (value: typeof reply) => unknown) =>
      Promise.resolve(reply).then(onDone),
  };
  return { from: () => query };
}

beforeEach(() => {
  vi.mocked(requireSession).mockReset();
  vi.mocked(serverClient).mockReset();
  vi.mocked(revalidatePath).mockReset();
});

describe("server actions", () => {
  it("cover accepting or labeling a group, confirming a transfer and a rule from the inbox", () => {
    expect(ACTIONS.map(([name]) => name).sort()).toEqual([
      "acceptGroupAction",
      "addRuleFromInboxAction",
      "confirmTransferAction",
      "labelGroupAction",
      "sortByRuleAction",
      "undoRuleSortAction",
    ]);
  });

  it("refreshes every screen that shows a row's label after Change All", async () => {
    vi.mocked(serverClient).mockResolvedValue(
      clientWithNoRows() as unknown as Awaited<ReturnType<typeof serverClient>>,
    );

    const result = await reviewActions.labelGroupAction(["row-1"], "Pharmacy");

    // The client matches no rows, as if they all left review meanwhile.
    expect(result).toEqual({
      ok: false,
      message: "These rows have changed, so none were saved. Check the rows, then try again.",
    });
    expect(vi.mocked(revalidatePath).mock.calls.map(([path]) => path).sort()).toEqual([
      "/",
      "/(app)/trips/[id]",
      "/accounts",
      "/budget",
      "/recurring",
      "/review",
      "/rules",
      "/transactions",
      "/trips",
    ]);
  });

  it("refreshes the Rules screen and every screen a rule's sort changes", async () => {
    vi.mocked(serverClient).mockResolvedValue(
      clientWithNoRows() as unknown as Awaited<ReturnType<typeof serverClient>>,
    );

    await reviewActions.undoRuleSortAction({
      ruleId: "rule-1",
      created: false,
      type: "transfer",
      categoryId: null,
      fromNoType: ["row-1"],
      fromSpending: [],
    });

    expect(vi.mocked(revalidatePath).mock.calls.map(([path]) => path).sort()).toEqual([
      "/",
      "/(app)/trips/[id]",
      "/accounts",
      "/budget",
      "/recurring",
      "/review",
      "/rules",
      "/transactions",
      "/trips",
    ]);
  });

  it.each(ACTIONS)(
    "%s checks the session before it reaches the database",
    async (_name, action) => {
      vi.mocked(requireSession).mockRejectedValue(REDIRECT);

      await expect(
        (action as (...args: unknown[]) => Promise<unknown>)(["row-1", "row-2"], {
          type: "income",
        }),
      ).rejects.toBe(REDIRECT);
      expect(serverClient).not.toHaveBeenCalled();
    },
  );

  it("refreshes every screen confirming a transfer changes", async () => {
    vi.mocked(serverClient).mockResolvedValue(
      clientWithNoRows() as unknown as Awaited<ReturnType<typeof serverClient>>,
    );

    await reviewActions.confirmTransferAction(["row-1", "row-2"]);

    expect(vi.mocked(revalidatePath).mock.calls.map(([path]) => path).sort()).toEqual([
      "/",
      "/(app)/trips/[id]",
      "/accounts",
      "/budget",
      "/recurring",
      "/review",
      "/rules",
      "/transactions",
      "/trips",
    ]);
  });

  it("keeps the accept when its offer's reads fail, offers nothing, and reports it once", async () => {
    // The write gives back the row it changed, and there are no rules. Every other read is refused.
    const answer = (reply: CannedReply) => replyingClient(reply).from("transactions");
    vi.mocked(serverClient).mockResolvedValue({
      from: (table: string) => ({
        select: () => answer(table === "rules" ? { data: [] } : REFUSED),
        update: () => answer({ data: [{ id: "row-1", type: "income" }] }),
      }),
    } as unknown as Awaited<ReturnType<typeof serverClient>>);
    takeReports();

    const result = await reviewActions.acceptGroupAction(["row-1"], { type: "income" });

    expect(result).toEqual({ ok: true, notice: "1 row was saved.", saved: 1, total: 1 });
    const { routes, reported } = takeReports();
    expect(routes).toEqual(["/review"]);
    expectReports(reported, ["read-accounts"]);
  });

  it("refreshes every screen accepting a group changes", async () => {
    vi.mocked(serverClient).mockResolvedValue(
      clientWithNoRows() as unknown as Awaited<ReturnType<typeof serverClient>>,
    );

    await reviewActions.acceptGroupAction(["row-1"], { type: "income" });

    expect(vi.mocked(revalidatePath).mock.calls.map(([path]) => path).sort()).toEqual([
      "/",
      "/(app)/trips/[id]",
      "/accounts",
      "/budget",
      "/recurring",
      "/review",
      "/rules",
      "/transactions",
      "/trips",
    ]);
  });
});
