import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { requireSession, serverClient } from "@/features/auth/requireSession";
import { REFUSED, replyingClient } from "@/lib/__fixtures__/replyingClient";
import * as actions from "./actions";
import { deleteTrip } from "./tripChanges";

vi.mock("@/features/auth/requireSession", () => ({
  requireSession: vi.fn(),
  serverClient: vi.fn(),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("@/features/monitoring/report", () => import("@/features/monitoring/__fixtures__/reportsByRoute"));
vi.mock("./tripChanges", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./tripChanges")>();
  return { ...actual, deleteTrip: vi.fn(actual.deleteTrip) };
});

const TRIP = "11111111-2222-4333-8444-555555555555";
const CATEGORY = "11111111-2222-4333-8444-666666666666";

const ACTIONS: Record<keyof typeof actions, () => Promise<unknown>> = {
  createTripAction: () => actions.createTripAction(TRIP, "Lake Weekend"),
  renameTripAction: () => actions.renameTripAction(TRIP, "Lake Weekend"),
  deleteTripAction: () => actions.deleteTripAction(TRIP, 0),
  addTripCategoryAction: () => actions.addTripCategoryAction(TRIP, { name: "Food", planned: "" }),
  renameTripCategoryAction: () => actions.renameTripCategoryAction(TRIP, { id: CATEGORY, name: "Food" }),
  orderTripCategoriesAction: () => actions.orderTripCategoriesAction(TRIP, [CATEGORY]),
  deleteTripCategoryAction: () =>
    actions.deleteTripCategoryAction(TRIP, { id: CATEGORY, shownTransactions: 0, shownPlannedMinor: null }),
  savePlannedAmountsAction: () => actions.savePlannedAmountsAction(TRIP, { [CATEGORY]: "5" }),
};

beforeEach(() => {
  vi.mocked(requireSession).mockReset();
  vi.mocked(serverClient)
    .mockReset()
    .mockResolvedValue(replyingClient(REFUSED) as Awaited<ReturnType<typeof serverClient>>);
  vi.mocked(revalidatePath).mockReset();
  vi.mocked(redirect).mockReset();
});

describe.each(Object.entries(ACTIONS))("%s", (_name, act) => {
  it("checks the session before it reaches the database", async () => {
    const loggedOut = new Error("redirected to log in");
    vi.mocked(requireSession).mockRejectedValue(loggedOut);

    await expect(act()).rejects.toBe(loggedOut);
    expect(serverClient).not.toHaveBeenCalled();
  });

  it("refreshes the trips and every screen that offers one, even after a refused save", async () => {
    expect(await act()).toMatchObject({ ok: false });

    const paths = vi.mocked(revalidatePath).mock.calls.map(([path]) => path);
    expect(paths).toEqual(expect.arrayContaining(["/trips", "/(app)/trips/[id]", "/transactions", "/review"]));
    expect(redirect).not.toHaveBeenCalled();
  });
});

it("goes to the list once a trip is deleted, in place of its own page, which is gone", async () => {
  vi.mocked(deleteTrip).mockResolvedValueOnce({ ok: true });

  await actions.deleteTripAction(TRIP, 0);

  expect(redirect).toHaveBeenCalledExactlyOnceWith("/trips", "replace");
});
