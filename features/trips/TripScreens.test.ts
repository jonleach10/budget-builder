import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { Countries } from "@/features/settings/countries";
import { recordingClient } from "@/lib/__fixtures__/recordingClient";
import { BILL, LAKE, PORTUGAL, ROWS, tripTables } from "./__fixtures__/tripTables";
import { loadTrip, loadTripsList } from "./loadTrips";
import { ROW_ACTIONS } from "@/features/transactions/__fixtures__/rowEditActions";
import { TripScreen } from "./TripScreen";
import { TripsScreen } from "./TripsScreen";

const session = vi.hoisted(() => ({ client: null as unknown }));

vi.mock("@/features/auth/requireSession", () => ({
  requireSession: vi.fn(),
  serverClient: async () => session.client,
}));
vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  useRouter: () => ({ push: vi.fn() }),
}));

type Options = Parameters<typeof tripTables>[0];

async function drawTrip(options?: Options, countries: Countries = "us-and-germany", id = PORTUGAL) {
  session.client = recordingClient(tripTables(options)).client;
  const trip = await loadTrip(id, countries);
  if (trip === "missing") throw new Error("Expected the trip.");
  return renderToStaticMarkup(createElement(TripScreen, { trip, rowActions: ROW_ACTIONS }));
}

/** The words as they're read, with a bar where one element ends and another starts. */
const wordsIn = (html: string) =>
  html
    .replace(/<[^>]+>/g, "|")
    .replace(/&#x27;/g, "'")
    .replace(/\|+/g, "|");

const labels = (html: string) => [...html.matchAll(/aria-label="([^"]+)"/g)].map(([, label]) => label);

describe("the trips list", () => {
  it("links each trip to its page, with its figures", async () => {
    session.client = recordingClient(tripTables()).client;
    const html = renderToStaticMarkup(
      createElement(TripsScreen, { list: await loadTripsList("us-and-germany") }),
    );

    expect(html).toContain(`href="/trips/${PORTUGAL}"`);
    expect(wordsIn(html)).toContain(
      "|Portugal Trip|Sep and Oct 2026|Newest row Oct 5|4 rows|$1,500.00|$1,284.00|$216.00|",
    );
    expect(html.match(/>New Trip</g)).toHaveLength(1);
  });

  it("offers a first trip when there are none", () => {
    const html = renderToStaticMarkup(
      createElement(TripsScreen, { list: { subtitle: "", notice: null, trips: [] } }),
    );

    expect(wordsIn(html)).toContain("|No Trips Yet|Create one to add up spending across months.|New Trip|");
    expect(html).not.toContain("<table");
  });

  it("says when it can't be loaded, and offers no new trip", () => {
    const html = renderToStaticMarkup(createElement(TripsScreen, { list: null }));

    expect(wordsIn(html)).toContain("Your trips can't be loaded. Reload the page to try again.");
    expect(html).not.toContain("New Trip");
  });
});

describe("a trip's page", () => {
  it("shows the worked example in its summary, by trip category and by month", async () => {
    const words = wordsIn(await drawTrip());

    expect(words).toContain("|$1,284.00| spent, |$216.00 left|.|");
    expect(words).toContain("|Food|$100.00|$100.00|");
    expect(words).toContain("|October 2026|3 rows|$684.00 counted|");
    expect(words).toContain("|SAMPLE DINNER|Paid back $100.00 on Nov 2, Sandbox Savings|Sandbox Card|Food|-$200.00|$100.00|Edit|");
    expect(words).toContain("|Trip Total|$1,284.00|");
  });

  it("names every field and button after what it's for", async () => {
    const named = labels(await drawTrip());

    for (const label of ["Planned for Flights", "Edit SAMPLE HOTEL", "Move Lodging up", "Rename Food", "Delete Food"]) {
      expect(named).toContain(label);
    }
    expect(named).not.toContain("Planned for No Trip Category");
  });

  it("has no Left and Used without a plan", async () => {
    const words = wordsIn(await drawTrip({ plans: {} }));

    expect(words).toContain("|$1,284.00| spent |across 4 rows|.|");
    expect(words).toContain("|Trip Category|Planned|Spent|Flights|");
    expect(words).not.toContain("|Used|");
  });

  it("marks what's over by a sign, an icon and a color", async () => {
    const html = await drawTrip({ plans: { [ROWS.flights.trip_category_id as string]: 50000 } });

    expect(html).toMatch(/text-ember-glow"><svg[^>]*>.*?<\/svg>-\$784\.00</);
  });

  it("lists a part under its own name, and opens the row it's a part of", async () => {
    const html = await drawTrip({ rows: [BILL] });

    expect(labels(html)).toContain("Edit Picnic");
    expect(wordsIn(html)).toContain("|Picnic|SAMPLE BILL|");
    expect(wordsIn(html)).toContain("|SAMPLE BILL|Personal|");
  });

  it("starts a new trip with a place for its first category, and nothing to save", async () => {
    const html = await drawTrip({}, "us-and-germany", LAKE);
    const words = wordsIn(html);

    expect(words).toContain("|No Transactions in This Trip|");
    expect(words).toContain("|No trip categories yet. Add one to plan what you spend.|");
    expect(words).toContain("|Add Trip Category|");
    expect(words).not.toMatch(/Save Planned Amounts|By Trip Category|Trip Total/);
  });

  it("says when it can't be loaded, and offers nothing to change", () => {
    const words = wordsIn(renderToStaticMarkup(createElement(TripScreen, { trip: null, rowActions: ROW_ACTIONS })));

    expect(words).toContain("This trip can't be loaded. Reload the page to try again.");
    expect(words).not.toContain("Delete Trip");
  });
});
