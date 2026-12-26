import { describe, expect, it } from "vitest";
import { isPublicPath, routeFor } from "./routeFor";

describe("routeFor", () => {
  describe("with no session", () => {
    it.each(["/overview", "/visualization", "/anything/else"])(
      "sends %s to the login page",
      (path) => {
        expect(routeFor(path, "signed-out")).toBe("/login");
      },
    );

    it("stays on the login page", () => {
      expect(routeFor("/login", "signed-out")).toBeNull();
    });

    it.each(["/login/mfa", "/login/mfa/setup"])(
      "sends %s back to the login page",
      (path) => {
        expect(routeFor(path, "signed-out")).toBe("/login");
      },
    );
  });

  describe("with a password and no authenticator", () => {
    it.each(["/overview", "/visualization", "/login", "/login/mfa"])(
      "sends %s to authenticator setup",
      (path) => {
        expect(routeFor(path, "needs-mfa-setup")).toBe("/login/mfa/setup");
      },
    );

    it("stays on authenticator setup", () => {
      expect(routeFor("/login/mfa/setup", "needs-mfa-setup")).toBeNull();
    });
  });

  describe("with a password and an authenticator", () => {
    it.each(["/overview", "/visualization", "/login", "/login/mfa/setup"])(
      "sends %s to code entry",
      (path) => {
        expect(routeFor(path, "needs-mfa-code")).toBe("/login/mfa");
      },
    );

    it("stays on code entry", () => {
      expect(routeFor("/login/mfa", "needs-mfa-code")).toBeNull();
    });
  });

  describe("with a full session", () => {
    it.each(["/", "/login", "/login/mfa", "/login/mfa/setup"])(
      "sends %s to the home page",
      (path) => {
        expect(routeFor(path, "signed-in")).toBe("/overview");
      },
    );

    it.each(["/overview", "/visualization", "/anything/else", "/manifest.webmanifest"])(
      "allows %s",
      (path) => {
        expect(routeFor(path, "signed-in")).toBeNull();
      },
    );
  });

  it.each([
    ["signed-out", "/login"],
    ["needs-mfa-setup", "/login/mfa/setup"],
    ["needs-mfa-code", "/login/mfa"],
    ["signed-in", "/overview"],
  ] as const)("never opens the outage page by its address when %s", (stage, target) => {
    expect(routeFor("/login/unavailable", stage)).toBe(target);
  });

  it("doesn't treat a path that only starts with the same letters as login", () => {
    expect(routeFor("/loginhistory", "signed-out")).toBe("/login");
    expect(routeFor("/loginhistory", "signed-in")).toBeNull();
  });
});

describe("isPublicPath", () => {
  it.each(["/", "/manifest.webmanifest"])("lets anyone read %s", (path) => {
    expect(isPublicPath(path)).toBe(true);
  });

  it.each([
    "/overview",
    "/login",
    "/demo",
    "//",
    "/manifest.webmanifest/",
    "/manifest.webmanifest/overview",
    "/manifest",
    "/MANIFEST.WEBMANIFEST",
    "",
  ])("keeps %j behind the login", (path) => {
    expect(isPublicPath(path)).toBe(false);
  });
});
