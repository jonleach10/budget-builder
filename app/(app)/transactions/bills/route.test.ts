import { beforeEach, describe, expect, it, vi } from "vitest";
import { requireSession, serverClient } from "@/features/auth/requireSession";
import { expectReports } from "@/features/monitoring/__fixtures__/expectReports";
import { takeReports } from "@/features/monitoring/__fixtures__/reportsByRoute";
import { currentCountries } from "@/features/settings/currentCountries";
import { REFUSED, replyingClient, type CannedReply } from "@/lib/__fixtures__/replyingClient";
import { GET } from "./route";

vi.mock("@/features/auth/requireSession", () => ({
  requireSession: vi.fn(),
  serverClient: vi.fn(),
}));
vi.mock("@/features/settings/currentCountries", () => ({ currentCountries: vi.fn() }));
vi.mock("@/features/monitoring/report", () => import("@/features/monitoring/__fixtures__/reportsByRoute"));

const ROW = "11111111-2222-4333-8444-555555555555";

function useDatabase(reply: CannedReply): void {
  vi.mocked(serverClient).mockResolvedValue(
    replyingClient(reply) as Awaited<ReturnType<typeof serverClient>>,
  );
}

const ask = (query: string) =>
  GET(new Request(`https://example.com/transactions/bills${query}`));

beforeEach(() => {
  vi.mocked(requireSession).mockReset();
  vi.mocked(serverClient).mockReset();
  vi.mocked(currentCountries).mockReset().mockResolvedValue("us-and-germany");
  takeReports();
});

describe("the address of a shop's bills", () => {
  it("checks the session before it reaches the database", async () => {
    const redirect = new Error("redirected to log in");
    vi.mocked(requireSession).mockRejectedValue(redirect);

    await expect(ask(`?row=${ROW}`)).rejects.toBe(redirect);
    expect(serverClient).not.toHaveBeenCalled();
  });

  it("gives the bills as JSON that nothing keeps", async () => {
    // One reply for every read: an account, and a row on it that names no merchant.
    useDatabase({
      data: [{
        id: ROW,
        account_id: ROW,
        country: "US",
        posted_on: "2026-10-05",
        amount_minor: -2000,
        currency: "USD",
        description: "",
        parts: [],
      }],
    });

    const reply = await ask(`?row=${ROW}`);

    expect(reply.status).toBe(200);
    expect(reply.headers.get("cache-control")).toBe("no-store");
    expect(await reply.json()).toMatchObject({ rows: [], parts: [], trips: { stored: {}, forNew: null } });
    expectReports(takeReports().reported, []);
  });

  it("fails without a word of the row when the read does, and reports it by name", async () => {
    useDatabase(REFUSED);

    const reply = await ask(`?row=${ROW}`);

    expect(reply.status).toBe(500);
    expect(await reply.json()).toBeNull();
    const { routes, reported } = takeReports();
    expect(routes).toEqual(["/transactions"]);
    // The trips are read on their own, so they say so too.
    expectReports(reported, ["read-accounts", "read-trips"]);
  });

  it.each(["", "?row=1", `?row=${ROW}`])("says 404 for a row it can't find: %j", async (query) => {
    useDatabase({ data: [] });

    const reply = await ask(query);

    expect(reply.status).toBe(404);
    expect(reply.headers.get("cache-control")).toBe("no-store");
    expectReports(takeReports().reported, []);
  });
});
