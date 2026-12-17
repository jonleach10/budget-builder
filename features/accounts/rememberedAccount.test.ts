import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LAST_ACCOUNT_COOKIE, readAccountParams } from "./accountParams";
import { ACCOUNTS_PATH, accountsHref, createRememberedAccount } from "./rememberedAccount";

const CARD = "1f0c2a9e-5b7d-4c3e-9a1b-2d3e4f5a6b7c";
const GIRO = "8a6b1c2d-3e4f-4a5b-8c7d-9e0f1a2b3c4d";

/**
 * A browser's cookies, as far as this feature uses them: kept by name and path,
 * and sent to the addresses under their path, the longest path first (RFC 6265, 5.4).
 */
function fakeBrowser() {
  const kept = new Map<string, { name: string; value: string; path: string }>();

  return {
    set(cookie: string) {
      const [pair, ...attributes] = cookie.split("; ");
      const [name, value] = pair.split("=");
      const read = (key: string) =>
        attributes.find((attribute) => attribute.startsWith(`${key}=`))?.slice(key.length + 1);
      const path = read("path") ?? "/";
      if (read("max-age") === "0") kept.delete(`${name} ${path}`);
      else kept.set(`${name} ${path}`, { name, value, path });
    },
    sentTo: (address: string) =>
      [...kept.values()]
        .filter(({ path }) => path === "/" || address === path || address.startsWith(`${path}/`))
        .sort((a, b) => b.path.length - a.path.length)
        .map(({ name, value }) => `${name}=${value}`)
        .join("; "),
    cookies: () => [...kept.values()],
  };
}

let browser: ReturnType<typeof fakeBrowser>;

/** Opens a new tab on this address: its own copy of the code, over the browser's one set of cookies. */
function openTab(address: string) {
  const document = Object.defineProperty(new EventTarget(), "cookie", {
    get: () => browser.sentTo(address),
    set: (cookie: string) => browser.set(cookie),
  });
  const window = new EventTarget();
  const remembered = createRememberedAccount();

  /** Runs the tab's code with its own document and window. */
  const inTab = <T>(work: () => T): T => {
    vi.stubGlobal("document", document);
    vi.stubGlobal("window", window);
    return work();
  };

  return {
    document,
    window,
    /** Accounts shows this account. */
    show: (accountId: string) => inTab(() => remembered.remember(accountId)),
    link: () => inTab(() => accountsHref(remembered.current())),
    subscribe: (onChange: () => void) => inTab(() => remembered.subscribe(onChange)),
  };
}

/** The account the server opens for the bare address, read as Next reads its cookies. */
function serverOpens(): string | null {
  const { cookies } = new NextRequest("http://x/accounts", {
    headers: { cookie: browser.sentTo("/accounts") },
  });
  return readAccountParams({}, cookies.get(LAST_ACCOUNT_COOKIE)?.value, "2026-11-08").accountId;
}

beforeEach(() => {
  browser = fakeBrowser();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("a link to Accounts", () => {
  it("is the bare address while no account is remembered", () => {
    expect(ACCOUNTS_PATH).toBe("/accounts");
    expect(openTab("/").link()).toBe("/accounts");
    expect(serverOpens()).toBeNull();
  });

  it("names the remembered account on any screen of a new tab", () => {
    openTab("/accounts").show(CARD);

    expect(openTab("/budget").link()).toBe(`/accounts?account=${CARD}`);
    expect(serverOpens()).toBe(CARD);
  });

  it("follows the account shown last, so it never names the one before", () => {
    // A page fetched ahead or visited is kept by address. With the account in
    // the address, a kept page is always the account the link names.
    const tab = openTab("/accounts");

    tab.show(CARD);
    expect(tab.link()).toBe(`/accounts?account=${CARD}`);

    tab.show(GIRO);
    expect(tab.link()).toBe(`/accounts?account=${GIRO}`);
  });

  it.each([
    ["isn't an ID", "somewhere"],
    ["is empty", ""],
    ["is an address", "//example.com"],
    ["holds more than an ID", `${CARD}&period=all`],
    ["is badly encoded", "%E0%A4%A"],
  ])("ignores a cookie that %s, as the server does", (_, value) => {
    browser.set(`last-account=${value}; path=/`);

    expect(openTab("/budget").link()).toBe("/accounts");
    expect(serverOpens()).toBeNull();
  });

  it("isn't misled by another cookie with a similar name", () => {
    browser.set(`my-last-account=${GIRO}; path=/`);

    expect(openTab("/budget").link()).toBe("/accounts");
  });
});

describe("two tabs", () => {
  /** A tab's sidebar: the link it shows, read again only when it's told to. */
  function sidebarOf(tab: ReturnType<typeof openTab>) {
    let shown = tab.link();
    const stop = tab.subscribe(() => {
      shown = tab.link();
    });
    return { link: () => shown, stop };
  }

  it("moves the link when its own tab shows another account", () => {
    const tab = openTab("/accounts");
    const sidebar = sidebarOf(tab);

    tab.show(CARD);
    expect(sidebar.link()).toBe(`/accounts?account=${CARD}`);

    sidebar.stop();
    tab.show(GIRO);
    expect(sidebar.link()).toBe(`/accounts?account=${CARD}`);
  });

  it.each([
    ["comes back to its window", "window", "focus"],
    ["comes back to its tab", "document", "visibilitychange"],
  ] as const)("follows an account picked in the other tab when the owner %s", (_, on, event) => {
    openTab("/accounts").show(CARD);
    const first = openTab("/budget");
    const sidebar = sidebarOf(first);
    expect(sidebar.link()).toBe(`/accounts?account=${CARD}`);

    openTab("/accounts").show(GIRO);
    first[on].dispatchEvent(new Event(event));
    expect(sidebar.link()).toBe(`/accounts?account=${GIRO}`);

    sidebar.stop();
    openTab("/accounts").show(CARD);
    first[on].dispatchEvent(new Event(event));
    expect(sidebar.link()).toBe(`/accounts?account=${GIRO}`);
  });

  it("leaves the bare address once the other tab shows a first account, so a kept bare copy is never opened", () => {
    // With nothing remembered, this tab may hold a copy of /accounts on the
    // first account. After a pick in the other tab, that copy would be wrong.
    const first = openTab("/budget");
    const sidebar = sidebarOf(first);
    expect(sidebar.link()).toBe("/accounts");

    openTab("/accounts").show(GIRO);
    first.window.dispatchEvent(new Event("focus"));

    expect(sidebar.link()).toBe(`/accounts?account=${GIRO}`);
    sidebar.stop();
  });
});

describe("a cookie from before, kept for /accounts alone", () => {
  const OLD = `last-account=${CARD}; path=/accounts; max-age=31536000; samesite=lax`;

  it("still opens its account, through the bare address, until Accounts shows one", () => {
    browser.set(OLD);

    expect(openTab("/budget").link()).toBe("/accounts");
    expect(serverOpens()).toBe(CARD);
  });

  it("is gone once Accounts shows an account, with the new one in its place", () => {
    browser.set(OLD);

    openTab("/accounts").show(CARD);

    expect(browser.cookies()).toEqual([{ name: "last-account", value: CARD, path: "/" }]);
    expect(openTab("/budget").link()).toBe(`/accounts?account=${CARD}`);
  });

  it("never wins over the new one, in a link or on the server", () => {
    // A tab still on the old code can write its cookie after the new one.
    openTab("/accounts").show(GIRO);
    browser.set(OLD);
    expect(browser.sentTo("/accounts")).toBe(`last-account=${CARD}; last-account=${GIRO}`);

    expect(openTab("/accounts").link()).toBe(`/accounts?account=${GIRO}`);
    expect(openTab("/budget").link()).toBe(`/accounts?account=${GIRO}`);
    expect(serverOpens()).toBe(GIRO);
  });
});
