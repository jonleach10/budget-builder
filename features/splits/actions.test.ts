import { revalidatePath } from "next/cache";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { requireSession, serverClient } from "@/features/auth/requireSession";
import { REFUSED, replyingClient } from "@/lib/__fixtures__/replyingClient";
import { removeSplitAction, saveSplitAction } from "./actions";

vi.mock("@/features/auth/requireSession", () => ({
  requireSession: vi.fn(),
  serverClient: vi.fn(),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/features/monitoring/report", () => import("@/features/monitoring/__fixtures__/reportsByRoute"));

const ROW = "11111111-2222-4333-8444-555555555555";
const PART = { storedId: null, amountMinor: -500, type: "personal", categoryId: null, name: "" } as const;

const ACTIONS: [string, () => Promise<unknown>][] = [
  ["saveSplitAction", () => saveSplitAction(ROW, { parts: [PART, PART], shown: null })],
  ["removeSplitAction", () => removeSplitAction(ROW, [ROW])],
];

beforeEach(() => {
  vi.mocked(requireSession).mockReset();
  vi.mocked(serverClient).mockReset();
  vi.mocked(revalidatePath).mockReset();
});

describe.each(ACTIONS)("%s", (_name, act) => {
  it("checks the session before it reaches the database", async () => {
    const redirect = new Error("redirected to log in");
    vi.mocked(requireSession).mockRejectedValue(redirect);

    await expect(act()).rejects.toBe(redirect);
    expect(serverClient).not.toHaveBeenCalled();
  });

  it("refreshes every screen, even after a refused save", async () => {
    vi.mocked(serverClient).mockResolvedValue(
      replyingClient(REFUSED) as Awaited<ReturnType<typeof serverClient>>,
    );

    expect(await act()).toMatchObject({ ok: false });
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
