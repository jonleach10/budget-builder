import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { fetchRates } from "@/features/fx/fetchRates";
import { ratesServiceUrl } from "@/features/fx/ratesAddress";
import { fakeRates } from "./fakeRates.ts";
import { RATES_SETTING, startRatesStandIn, type RatesStandIn } from "./ratesStandIn.ts";

const QUERY = "?from=2024-02-26&to=2024-03-04&base=EUR&quotes=USD";

let standIn: RatesStandIn;

beforeAll(async () => {
  standIn = await startRatesStandIn();
});

afterAll(async () => {
  await standIn.close();
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("startRatesStandIn", () => {
  it("listens on 127.0.0.1 only, on a port of its own", () => {
    const { hostname, port, pathname } = new URL(standIn.url);

    expect(hostname).toBe("127.0.0.1");
    expect(Number(port)).toBeGreaterThan(0);
    expect(pathname).toBe("/v2/providers/ecb/rates");
  });

  it("has an address the app's rates check keeps", () => {
    expect(ratesServiceUrl(standIn.url)).toBe(standIn.url);
    expect(RATES_SETTING).toBe("FX_RATES_URL");
  });

  it.each([
    ["EUR to USD", QUERY],
    ["USD to EUR", "?from=2024-02-28&to=2024-03-01&base=USD&quotes=EUR"],
    ["one day", "?from=2024-02-29&to=2024-02-29&base=EUR&quotes=USD"],
  ])("answers %s with the same rows as fakeRates", async (_label, query) => {
    const response = await fetch(`${standIn.url}${query}`);

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toMatch(/^application\/json/);
    expect(await response.json()).toEqual(
      await (await fakeRates(`${standIn.url}${query}`)).json(),
    );
  });

  it("gives a rate of 1.08 for every day asked, weekends too", async () => {
    const rows: { date: string; rate: number }[] = await (
      await fetch(`${standIn.url}${QUERY}`)
    ).json();

    expect(rows.map(({ date }) => date)).toEqual([
      "2024-02-26",
      "2024-02-27",
      "2024-02-28",
      "2024-02-29",
      "2024-03-01",
      "2024-03-02",
      "2024-03-03",
      "2024-03-04",
    ]);
    expect(new Set(rows.map(({ rate }) => rate))).toEqual(new Set([1.08]));
  });

  it("answers another path with 404", async () => {
    const response = await fetch(new URL(`/v1/latest${QUERY}`, standIn.url));

    expect(response.status).toBe(404);
  });

  it("answers anything but GET with 405", async () => {
    const response = await fetch(`${standIn.url}${QUERY}`, { method: "POST" });

    expect(response.status).toBe(405);
  });

  it("gives fetchRates the same rates as the seed's fakeRates", async () => {
    vi.stubEnv(RATES_SETTING, standIn.url);
    const range = { from: "2024-02-26", to: "2024-03-04", base: "EUR", target: "USD" };
    // Even if the setting were ignored, no request leaves the machine.
    const loopbackOnly: typeof fetch = async (input, init) => {
      if (new URL(String(input)).hostname !== "127.0.0.1") {
        throw new Error("Asked a rates service off this machine.");
      }
      return globalThis.fetch(input, init);
    };

    const fromStandIn = await fetchRates({ ...range, fetch: loopbackOnly });
    const fromSeed = await fetchRates({ ...range, fetch: fakeRates });

    expect(fromStandIn).toEqual(fromSeed);
    expect(fromStandIn["2024-02-29"]).toBe("1.08");
  });

  it("stops listening once closed", async () => {
    const other = await startRatesStandIn();
    await other.close();

    await expect(fetch(`${other.url}${QUERY}`)).rejects.toThrow();
  });
});
