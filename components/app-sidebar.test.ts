import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { AppSidebar, items, PENDING_ICON } from "./app-sidebar";
import { SidebarProvider } from "./ui/sidebar";

const link = vi.hoisted(() => ({
  pending: false,
  pathname: "/budget",
  accountsHref: "/accounts",
  /** Each Link rendered: its address, what it fetches on load, and whether a hover, touch or focus can change that. */
  rendered: [] as { href: unknown; prefetch: unknown; onIntent: boolean }[],
}));

vi.mock("next/navigation", () => ({ usePathname: () => link.pathname }));
vi.mock("next/link", async (importOriginal) => {
  const actual = await importOriginal<typeof import("next/link")>();
  const Real = actual.default;
  function RecordedLink(props: Parameters<typeof Real>[0]) {
    link.rendered.push({
      href: props.href,
      prefetch: props.prefetch,
      onIntent: [props.onMouseEnter, props.onTouchStart, props.onFocus].every(
        (handler) => typeof handler === "function",
      ),
    });
    return createElement(Real, props);
  }
  return {
    ...actual,
    default: RecordedLink,
    useLinkStatus: () => ({ pending: link.pending }),
  };
});
vi.mock("@/features/accounts/rememberedAccount", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/features/accounts/rememberedAccount")>()),
  useAccountsHref: () => link.accountsHref,
}));

const renderSidebar = () =>
  renderToStaticMarkup(createElement(SidebarProvider, null, createElement(AppSidebar)));

const html = renderSidebar();

describe("AppSidebar", () => {
  it("lists the screens in order", () => {
    const labels = [
      "Overview",
      "Budget",
      "Trips",
      "Accounts",
      "Recurring",
      "Transactions",
      "Review Inbox",
      "Import",
      "Rules",
      "Settings",
    ];
    const positions = labels.map((label) => html.indexOf(`>${label}<`));

    expect(positions).not.toContain(-1);
    expect(positions).toEqual([...positions].sort((a, b) => a - b));
  });

  it("names each icon when the pointer rests on it, only while it's folded", () => {
    const folded = renderToStaticMarkup(
      createElement(SidebarProvider, { defaultOpen: false }, createElement(AppSidebar)),
    );

    for (const { title } of items) {
      expect(folded).toContain(`title="${title}"`);
      expect(html).not.toContain(`title="${title}"`);
    }
  });

  it.each([
    ["Overview", "/"],
    ["Budget", "/budget"],
    ["Trips", "/trips"],
    ["Accounts", "/accounts"],
    ["Recurring", "/recurring"],
    ["Transactions", "/transactions"],
    ["Review Inbox", "/review"],
    ["Import", "/import"],
    ["Rules", "/rules"],
    ["Settings", "/settings"],
  ])("links %s to its route", (label, href) => {
    expect(html).toMatch(
      new RegExp(`href="${href}"[^>]*>.*?<span>${label}</span>`),
    );
  });

  it("has no unavailable screens left", () => {
    expect(html).not.toMatch(/<button[^>]*disabled=""/);
  });

  it("marks the current screen", () => {
    expect(html).toMatch(/data-active="true"[^>]*href="\/budget"/);
  });

  it("marks Trips on the page of one trip, and nothing beside it", () => {
    link.pathname = "/trips/11111111-2222-4333-8444-555555555555";
    try {
      const marked = renderSidebar().match(/data-active="true"[^>]*href="[^"]*"/g);
      expect(marked).toHaveLength(1);
      expect(marked?.[0]).toContain('href="/trips"');
    } finally {
      link.pathname = "/budget";
    }
  });

  it("no longer has Quick Start or Templates", () => {
    expect(html).not.toContain("Quick Start");
    expect(html).not.toContain("Templates");
  });

  it("fetches nothing on load, and every screen, Accounts too, on a hover, touch or focus", () => {
    link.rendered.length = 0;
    renderSidebar();

    expect(link.rendered).toHaveLength(items.length);
    for (const rendered of link.rendered) {
      expect(rendered, String(rendered.href)).toMatchObject({ prefetch: false, onIntent: true });
    }
  });

  describe("Accounts", () => {
    const accountsLink = (html: string) =>
      html.match(/<a [^>]*href="(\/accounts[^"]*)"[^>]*>.*?<span>Accounts<\/span>/)?.[1];

    it("names the account Accounts showed last, so a kept page is never the one before", () => {
      link.accountsHref = "/accounts?account=acc-giro";
      try {
        expect(accountsLink(renderSidebar())).toBe("/accounts?account=acc-giro");
      } finally {
        link.accountsHref = "/accounts";
      }
    });

    it("is the bare address while no account is remembered", () => {
      expect(accountsLink(html)).toBe("/accounts");
    });

    it("is still marked current on Accounts when its link names an account", () => {
      link.accountsHref = "/accounts?account=acc-giro";
      link.pathname = "/accounts";
      try {
        expect(renderSidebar()).toMatch(
          /data-active="true"[^>]*href="\/accounts\?account=acc-giro"/,
        );
      } finally {
        link.accountsHref = "/accounts";
        link.pathname = "/budget";
      }
    });
  });

  it("leaves every icon still while no click is waiting", () => {
    expect(html).not.toContain("animate-pulse");
  });

  it("pulses a waiting link's icon after 100 ms, or dims it when motion is reduced", () => {
    link.pending = true;
    try {
      const pending = renderSidebar();
      const icons = pending.match(/<svg[^>]*class="[^"]*animate-pulse[^"]*"/g) ?? [];

      expect(icons).toHaveLength(items.length);
      for (const icon of icons) expect(icon).toContain(PENDING_ICON);
      expect(PENDING_ICON).toContain("[animation-delay:100ms]");
      expect(PENDING_ICON).toContain("motion-reduce:animate-none");
      expect(PENDING_ICON).toContain("motion-reduce:opacity-50");
      // The hint changes no text or layout: the titles stay as they were.
      expect(pending.replace(/ class="[^"]*"/g, "")).toBe(html.replace(/ class="[^"]*"/g, ""));
    } finally {
      link.pending = false;
    }
  });
});
