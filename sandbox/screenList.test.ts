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

/** Whether one of a flow's tests scans the screen, by its name or as `screen` in a list that has the name. */
function scans(code: string, name: string): boolean {
  return code
    .split(/^\s*test\(/m)
    .some(
      (test) =>
        test.includes(`await expectAccessible(page, "${name}")`) ||
        (test.includes(`"${name}"`) && test.includes("await expectAccessible(page, screen)")),
    );
}

describe("the accessibility scan's screens", () => {
  it("has every page for an error, so a new one can't be left out", () => {
    const listed = [...ERROR_SCREENS.map(([, , file]) => file), ...SCREENS_IN_FLOWS.map(([, file]) => file)];
    expect(listed.filter((file) => file.startsWith("app/")).sort()).toEqual(
      globSync("app/**/{error,global-error,not-found}.tsx").sort(),
    );
  });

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
    expect(scans(readFileSync(`sandbox/flows/${flow}`, "utf8"), name)).toBe(true);
    if (!address.startsWith("/")) expect(existsSync(address)).toBe(true);
  });

  it("notices a scan that was taken out of a test that still names the screen", () => {
    const code = readFileSync("sandbox/flows/demo.spec.ts", "utf8");
    const without = code.replaceAll("await expectAccessible(page, screen);", "");
    expect(scans(without, "Demo Overview")).toBe(true);
    expect(scans(without, "Demo Budget")).toBe(false);
  });
});
