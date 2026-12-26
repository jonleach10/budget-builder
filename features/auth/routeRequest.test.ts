import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AuthReader } from "./readAuthStage";
import { routeRequest, type CookieAdapter } from "./routeRequest";

const REFRESHED = [
  { name: "sb-session", value: "fresh", options: { path: "/" } },
];
const CACHE_HEADERS = { "cache-control": "private, no-store" };

function authFor(aal: string | null, refresh: () => void): AuthReader {
  return {
    getClaims: async () => {
      refresh();
      return {
        data: aal === null ? null : { claims: { aal } },
        error: null,
      };
    },
    getUser: async () => ({ data: { user: { factors: [] } }, error: null }),
  };
}

function connectAs(aal: string | null, refreshes = false) {
  return (cookies: CookieAdapter): AuthReader =>
    authFor(aal, () => {
      if (refreshes) cookies.setAll(REFRESHED, CACHE_HEADERS);
    });
}

function requestFor(path: string): NextRequest {
  return new NextRequest(`http://localhost:3000${path}`, {
    headers: { cookie: "sb-session=stale" },
  });
}

describe("routeRequest", () => {
  it("redirects a logged-out request to the login page", async () => {
    const response = await routeRequest(requestFor("/overview"), connectAs(null));

    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe(
      "http://localhost:3000/login",
    );
  });

  it("redirects a password-only session to setup", async () => {
    const response = await routeRequest(requestFor("/overview"), connectAs("aal1"));

    expect(response.headers.get("location")).toBe(
      "http://localhost:3000/login/mfa/setup",
    );
  });

  it("lets a full session through", async () => {
    const response = await routeRequest(requestFor("/overview"), connectAs("aal2"));

    expect(response.headers.get("location")).toBeNull();
    expect(response.headers.get("x-middleware-next")).toBe("1");
  });

  it("gives the cookie adapter the request's cookies", async () => {
    let seen: { name: string; value: string }[] = [];
    await routeRequest(requestFor("/overview"), (cookies) => {
      seen = cookies.getAll();
      return authFor("aal2", () => {});
    });

    expect(seen).toEqual([{ name: "sb-session", value: "stale" }]);
  });

  it("keeps a refreshed session on a page that loads", async () => {
    const response = await routeRequest(
      requestFor("/overview"),
      connectAs("aal2", true),
    );

    expect(response.cookies.get("sb-session")?.value).toBe("fresh");
  });

  it("passes a refreshed session on to the page's own request", async () => {
    const response = await routeRequest(
      requestFor("/overview"),
      connectAs("aal2", true),
    );

    expect(response.headers.get("x-middleware-request-cookie")).toContain(
      "sb-session=fresh",
    );
  });

  it("keeps a refreshed session through a redirect", async () => {
    const response = await routeRequest(
      requestFor("/login"),
      connectAs("aal2", true),
    );

    expect(response.headers.get("location")).toBe("http://localhost:3000/overview");
    expect(response.cookies.get("sb-session")?.value).toBe("fresh");
  });

  it.each([
    ["a page that loads", "/overview", "aal2"],
    ["a redirect", "/login", "aal2"],
  ])("sends the cache headers on %s", async (_name, path, aal) => {
    const response = await routeRequest(
      requestFor(path),
      connectAs(aal, true),
    );

    expect(response.headers.get("cache-control")).toBe("private, no-store");
  });

  describe("at an address anyone may read", () => {
    const PUBLIC = ["/", "/manifest.webmanifest"];
    const BELOW_SIGNED_IN = [
      ["logged out", null],
      ["with a password only", "aal1"],
    ] as const;

    it.each(PUBLIC.flatMap((path) => BELOW_SIGNED_IN.map(([who, aal]) => [path, who, aal] as const)))(
      "shows %s to someone %s",
      async (path, _who, aal) => {
        const response = await routeRequest(requestFor(path), connectAs(aal));

        expect(response.status).toBe(200);
        expect(response.headers.get("x-middleware-next")).toBe("1");
      },
    );

    it.each(["", "?month=2026-10&view=germany"])(
      "sends a full session from the intro to the Overview, with the %j of an old bookmark",
      async (query) => {
        const response = await routeRequest(requestFor(`/${query}`), connectAs("aal2"));

        expect(response.status).toBe(307);
        expect(response.headers.get("location")).toBe(`http://localhost:3000/overview${query}`);
      },
    );

    it("answers a HEAD as it does a GET, and wants a login for anything else", async () => {
      for (const path of PUBLIC) {
        const asked = (method: string) =>
          routeRequest(new NextRequest(`http://localhost:3000${path}`, { method }), connectAs(null));

        expect((await asked("HEAD")).headers.get("x-middleware-next"), path).toBe("1");
        for (const method of ["PUT", "PATCH", "DELETE", "OPTIONS"]) {
          const response = await asked(method);
          expect(response.headers.get("x-middleware-next"), `${method} ${path}`).toBeNull();
          expect(response.headers.get("location"), `${method} ${path}`).toBe("http://localhost:3000/login");
        }
        // A save can't use a redirect, so it's refused in words.
        const save = await asked("POST");
        expect(save.status, path).toBe(401);
        expect(save.headers.get("x-middleware-next"), path).toBeNull();
        expect(await save.text(), path).toBe("logged-out");
      }
    });
  });
});

describe("routeRequest for a save", () => {
  const save = (path: string) =>
    new NextRequest(`http://localhost:3000${path}`, {
      method: "POST",
      headers: { cookie: "sb-session=stale" },
    });

  it.each([
    ["logged out", null],
    ["before the code", "aal1"],
  ])("refuses it in words the page can read, %s", async (_name, aal) => {
    const response = await routeRequest(save("/budget"), connectAs(aal, true));

    expect(response.status).toBe(401);
    // Next passes the text on for this exact type only.
    expect(response.headers.get("content-type")).toBe("text/plain");
    expect(await response.text()).toBe("logged-out");
    expect(response.headers.get("location")).toBeNull();
    expect(response.headers.get("x-middleware-next")).toBeNull();
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(response.cookies.get("sb-session")?.value).toBe("fresh");
  });

  it("lets a full session's save through", async () => {
    const response = await routeRequest(save("/budget"), connectAs("aal2"));

    expect(response.headers.get("x-middleware-next")).toBe("1");
  });

  it("still redirects a full session away from the log-in pages", async () => {
    const response = await routeRequest(save("/login"), connectAs("aal2"));

    expect(response.headers.get("location")).toBe("http://localhost:3000/overview");
  });
});

describe("routeRequest when the login service never answers", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  const never = () => new Promise<never>(() => {});
  const HTML = "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8";

  async function outage(
    path: string,
    init: { method?: string; accept: string },
    refreshes = false,
  ) {
    const request = new NextRequest(`http://localhost:3000${path}`, {
      method: init.method ?? "GET",
      headers: { cookie: "sb-session=stale", accept: init.accept },
    });
    const answer = routeRequest(request, (cookies) => ({
      getClaims: () => {
        if (refreshes) cookies.setAll(REFRESHED, CACHE_HEADERS);
        return never();
      },
      getUser: never,
    }));
    await vi.advanceTimersByTimeAsync(3_000);
    return answer;
  }

  /** Nothing behind the proxy runs for this request, except the outage page. */
  function expectRefused(response: Response) {
    expect(response.status).toBe(503);
    expect(response.headers.get("x-middleware-next")).toBeNull();
    expect(response.headers.get("location")).toBeNull();
    expect(response.headers.get("cache-control")).toContain("no-store");
  }

  it.each(["/overview", "/budget?month=2026-10", "/login", "/login/mfa"])(
    "shows the outage page in place of %s",
    async (path) => {
      const response = await outage(path, { accept: HTML });

      expectRefused(response);
      expect(response.headers.get("x-middleware-rewrite")).toBe(
        "http://localhost:3000/login/unavailable",
      );
    },
  );

  it.each([
    ["a save", { method: "POST", accept: "text/x-component" }],
    ["a form sent without scripts", { method: "POST", accept: HTML }],
    ["a click inside the app", { accept: "*/*" }],
  ])("refuses %s without running any page", async (_name, init) => {
    const response = await outage("/budget", init);

    expectRefused(response);
    expect(response.headers.get("x-middleware-rewrite")).toBeNull();
  });

  it("shows the intro all the same, because it holds nothing of the owner's", async () => {
    const response = await outage("/", { accept: HTML });

    expect(response.status).toBe(200);
    expect(response.headers.get("x-middleware-next")).toBe("1");
  });

  it("refuses a save sent to the intro's address", async () => {
    expectRefused(await outage("/", { method: "POST", accept: "text/x-component" }));
  });

  it.each([
    ["the outage page", { accept: HTML }],
    ["a bare refusal", { accept: "*/*" }],
  ])("keeps a session refreshed just before the limit on %s", async (_name, init) => {
    const response = await outage("/budget", init, true);

    expectRefused(response);
    expect(response.headers.get("set-cookie")).toContain("sb-session=fresh");
  });
});
