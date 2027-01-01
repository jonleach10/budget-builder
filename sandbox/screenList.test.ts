import { existsSync, globSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  ERROR_SCREENS,
  HALF_LOGGED_IN_SCREENS,
  LOGGED_OUT_SCREENS,
  SCREENS,
  SCREENS_IN_FLOWS,
} from "./flows/screenList.ts";

const ALL = [
  ...SCREENS,
  ...ERROR_SCREENS,
  ...LOGGED_OUT_SCREENS,
  ...HALF_LOGGED_IN_SCREENS,
  ...SCREENS_IN_FLOWS,
];

/** Each route in the app. A folder in parentheses isn't in the address. */
const ROUTES = globSync("app/**/page.tsx").map(
  (file) => file.replace(/^app|\/\([^)]+\)|\/page\.tsx$/g, "") || "/",
);

describe("the accessibility scan's screens", () => {
  it("has every route in the app, so a new screen can't be left out", () => {
    const listed = ALL.map(([, address]) => address.split("?")[0]).filter((address) => address.startsWith("/"));
    // Any address that isn't a screen opens the same page.
    const routes = ROUTES.map((route) => (route === "/[...path]" ? "/no-such-page" : route));

    expect(routes.length).toBeGreaterThan(10);
    expect([...new Set(listed)].sort()).toEqual(routes.sort());
  });

  it("has every page of the demo too", () => {
    const listed = ALL.map(([, address]) => address).filter((address) => address.startsWith("demo/"));
    expect([...new Set(listed)].sort()).toEqual(globSync("demo/app/**/page.tsx").sort());
  });

  it("gives every screen its own name, which the known list goes by", () => {
    const names = ALL.map(([name]) => name);
    expect(new Set(names).size).toBe(names.length);
  });

  it.each(SCREENS_IN_FLOWS)("scans %s (%s) in %s", (name, address, flow) => {
    const code = readFileSync(`sandbox/flows/${flow}`, "utf8");
    expect(code).toContain("await expectAccessible(page, ");
    expect(code).toContain(`"${name}"`);
    if (!address.startsWith("/")) expect(existsSync(address)).toBe(true);
  });
});
