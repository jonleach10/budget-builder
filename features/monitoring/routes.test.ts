import { globSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { knownRoute, routeOfAddress, routeOfPage, ROUTES } from "./routes";

/** Each screen's address. A folder in parentheses isn't in the address. */
const PAGES = globSync("app/**/page.tsx").map((file) => ({
  page: file.replace(/^app|\.tsx$/g, ""),
  route: file.replace(/^app|\/\([^)]+\)|\/page\.tsx$/g, "") || "/",
}));

describe("the list of routes", () => {
  it("covers every screen in the app, and nothing else", () => {
    expect([...ROUTES].sort()).toEqual(PAGES.map(({ route }) => route).sort());
  });
});

describe("knownRoute", () => {
  it("keeps a route on the list", () => {
    expect(knownRoute("/login/mfa")).toBe("/login/mfa");
  });

  it.each([
    ["an address with a query", "/transactions?month=2026-10"],
    ["an address with a value in it", "/transactions/SAMPLE-REWE"],
    ["a whole address", "https://example.com/transactions"],
    ["nothing", undefined],
    ["something that isn't text", ["/budget"]],
  ])("turns %s into other", (_name, value) => {
    expect(knownRoute(value)).toBe("other");
  });
});

describe("routeOfAddress", () => {
  it.each([
    ["/trips/11111111-2222-4333-8444-555555555555", "/trips/[id]"],
    ["/trips/SAMPLE-REWE", "/trips/[id]"],
    ["/trips", "/trips"],
    ["/budget", "/budget"],
    ["/recurring", "/recurring"],
    ["/recurring/SAMPLE-REWE", "other"],
    ["/trips/one/two", "other"],
    ["/SAMPLE-REWE", "other"],
  ])("reads %s as %s, with nothing of what was typed", (address, route) => {
    expect(routeOfAddress(address)).toBe(route);
  });
});

describe("routeOfPage", () => {
  // Next names a crashed page by its file under app/.
  it.each(PAGES)("reads $page as $route", ({ page, route }) => {
    expect(routeOfPage(page)).toBe(route);
  });

  it("keeps a page Next names by its address", () => {
    expect(routeOfPage("/budget")).toBe("/budget");
  });

  it.each([["/proxy"], ["/_not-found/page"], ["/(app)/SAMPLE/page"], [undefined]])(
    "turns %s into other",
    (page) => {
      expect(routeOfPage(page)).toBe("other");
    },
  );
});
