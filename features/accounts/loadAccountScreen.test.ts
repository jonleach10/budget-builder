import { describe, expect, it, vi } from "vitest";
import type { PeriodChoice } from "./period";
import { loadAccountScreen } from "./loadAccountScreen";

const session = vi.hoisted(() => ({ client: null as unknown }));

vi.mock("@/features/auth/requireSession", () => ({
  serverClient: async () => session.client,
}));

const CARD = {
  id: "acct-card",
  name: "Joint Card",
  last_four: "2222",
  country: "US",
  currency: "USD",
};
const GIROKONTO = {
  id: "acct-de",
  name: "Girokonto",
  last_four: "3333",
  country: "DE",
  currency: "EUR",
};

const PERIOD: PeriodChoice = { kind: "range", from: "2026-10", to: "2026-10" };
const TODAY = "2026-11-15";

/** Every read comes back in one page, and no account has rows. */
function fakeClient() {
  function query(data: unknown) {
    const builder = {
      select: () => builder,
      eq: () => builder,
      order: () => builder,
      range: () => builder,
      then: (onDone: (value: unknown) => unknown) =>
        Promise.resolve({ data, error: null }).then(onDone),
    };
    return builder;
  }

  return {
    from(table: string) {
      if (table === "accounts") return query([GIROKONTO, CARD]);
      return query([]);
    },
  };
}

describe("loadAccountScreen", () => {
  it("offers German accounts with US and Germany", async () => {
    session.client = fakeClient();

    const screen = await loadAccountScreen("acct-de", PERIOD, TODAY, "us-and-germany");

    expect(screen?.picker?.selected).toBe("acct-de");
    expect(screen?.picker?.options.map(({ id }) => id)).toEqual([
      "acct-de",
      "acct-card",
    ]);
  });

  // The address or the last-account cookie can still name it from before.
  it("falls back from a German account with US Only, as from a missing one", async () => {
    session.client = fakeClient();

    const screen = await loadAccountScreen("acct-de", PERIOD, TODAY, "us-only");

    expect(screen?.picker?.selected).toBe("acct-card");
    expect(screen?.picker?.options.map(({ id }) => id)).toEqual(["acct-card"]);
  });
});
