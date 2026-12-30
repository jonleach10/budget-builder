import { revalidatePath } from "next/cache";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { requireSession, serverClient } from "@/features/auth/requireSession";
import { expectReports } from "@/features/monitoring/__fixtures__/expectReports";
import { takeReports } from "@/features/monitoring/__fixtures__/reportsByRoute";
import { currentCountries } from "@/features/settings/currentCountries";
import { REFUSED, replyingClient } from "@/lib/__fixtures__/replyingClient";
import { DatabaseError } from "@/lib/databaseError";
import { addRowsToTripAction, loadRowsForTripAction } from "./bulkTripActions";

vi.mock("@/features/auth/requireSession", () => ({
  requireSession: vi.fn(),
  serverClient: vi.fn(),
}));
vi.mock("@/features/settings/currentCountries", () => ({ currentCountries: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/features/monitoring/report", () => import("@/features/monitoring/__fixtures__/reportsByRoute"));

const ROW = "11111111-2222-4333-8444-555555555555";
const TRIP = "11111111-2222-4333-8444-666666666666";

const load = () => loadRowsForTripAction([ROW]);
const add = () => addRowsToTripAction([{ id: ROW, trip: null }], { tripId: TRIP, tripCategoryId: null });

type Client = Awaited<ReturnType<typeof serverClient>>;

beforeEach(() => {
  vi.mocked(requireSession).mockReset();
  vi.mocked(serverClient).mockReset();
  vi.mocked(revalidatePath).mockReset();
  vi.mocked(currentCountries).mockReset().mockResolvedValue("us-and-germany");
  takeReports();
});

describe("server actions", () => {
  it.each<[string, () => Promise<unknown>]>([
    ["loadRowsForTripAction", load],
    ["addRowsToTripAction", add],
  ])("%s checks the session before it reaches the database", async (_name, act) => {
    const redirect = new Error("redirected to log in");
    vi.mocked(requireSession).mockRejectedValue(redirect);

    await expect(act()).rejects.toBe(redirect);
    expect(serverClient).not.toHaveBeenCalled();
  });

  it("refresh every screen with rows after a save, even a refused one", async () => {
    vi.mocked(serverClient).mockResolvedValue(replyingClient(REFUSED) as Client);

    expect(await add()).toMatchObject({ ok: false });
    expect(vi.mocked(revalidatePath).mock.calls.map(([path]) => path)).toEqual(
      expect.arrayContaining(["/transactions", "/trips", "/(app)/trips/[id]", "/budget"]),
    );
  });

  it("refresh nothing after reading", async () => {
    vi.mocked(serverClient).mockResolvedValue(replyingClient({ data: [] }) as Client);

    expect(await load()).toMatchObject({ ok: true });
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("answer in words when the countries setting can't be read", async () => {
    vi.mocked(serverClient).mockResolvedValue(replyingClient({ data: [] }) as Client);
    vi.mocked(currentCountries).mockRejectedValue(new DatabaseError("read-settings"));

    expect(await load()).toMatchObject({ ok: false });
    expectReports(takeReports().reported, ["read-settings"]);
  });
});
