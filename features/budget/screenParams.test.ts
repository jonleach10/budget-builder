import { describe, expect, it } from "vitest";
import { readScreenParams, screenHref, VIEWS, viewsFor } from "./screenParams";

const CURRENT = "2026-11";

describe("viewsFor", () => {
  it("gives US, Germany and Combined for US and Germany", () => {
    expect(viewsFor("us-and-germany")).toEqual(["us", "germany", "combined"]);
  });

  it("gives the US view alone for US Only", () => {
    expect(viewsFor("us-only")).toEqual(["us"]);
  });
});

describe("readScreenParams", () => {
  it("reads the month and view from the URL", () => {
    expect(
      readScreenParams({ month: "2026-03", view: "germany" }, CURRENT, VIEWS),
    ).toEqual({ month: "2026-03", view: "germany" });
  });

  it("starts at the current month and US", () => {
    expect(readScreenParams({}, CURRENT, VIEWS)).toEqual({
      month: CURRENT,
      view: "us",
    });
  });

  it.each(["2026-13", "2026-3", "2026-03-01", "soon", ""])(
    "falls back to the current month for the month %j",
    (month) => {
      expect(readScreenParams({ month }, CURRENT, VIEWS).month).toBe(CURRENT);
    },
  );

  it.each(["US", "france", ""])("falls back to US for the view %j", (view) => {
    expect(readScreenParams({ view }, CURRENT, VIEWS).view).toBe("us");
  });

  it("falls back when a value is repeated in the URL", () => {
    expect(
      readScreenParams(
        { month: ["2026-01", "2026-02"], view: ["germany", "combined"] },
        CURRENT,
        VIEWS,
      ),
    ).toEqual({ month: CURRENT, view: "us" });
  });

  it("keeps a good value when the other one is bad", () => {
    expect(
      readScreenParams({ month: "bad", view: "combined" }, CURRENT, VIEWS),
    ).toEqual({ month: CURRENT, view: "combined" });
  });

  // A link saved before the owner chose US Only still opens a screen.
  it.each(["germany", "combined"])(
    "falls back to US for the view %j with US Only, keeping the month",
    (view) => {
      expect(
        readScreenParams(
          { month: "2026-03", view },
          CURRENT,
          viewsFor("us-only"),
        ),
      ).toEqual({ month: "2026-03", view: "us" });
    },
  );
});

describe("screenHref", () => {
  it("puts the month and view in the URL", () => {
    expect(screenHref("/budget", { month: "2026-03", view: "germany" })).toBe(
      "/budget?month=2026-03&view=germany",
    );
  });

  it("leaves the month out for a screen that has none", () => {
    expect(screenHref("/recurring", { month: null, view: "germany" })).toBe("/recurring?view=germany");
  });

  it("gives URLs that readScreenParams reads back", () => {
    const params = { month: "2026-03", view: "combined" } as const;
    const query = new URL(screenHref("/", params), "https://example.test")
      .searchParams;

    expect(
      readScreenParams(Object.fromEntries(query.entries()), CURRENT, VIEWS),
    ).toEqual(params);
  });
});
