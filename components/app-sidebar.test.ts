import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { AppSidebar, items, PENDING_ICON } from "./app-sidebar";
import { SidebarProvider } from "./ui/sidebar";

const link = vi.hoisted(() => ({ pending: false }));

vi.mock("next/navigation", () => ({ usePathname: () => "/budget" }));
vi.mock("next/link", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/link")>()),
  useLinkStatus: () => ({ pending: link.pending }),
}));

const renderSidebar = () =>
  renderToStaticMarkup(createElement(SidebarProvider, null, createElement(AppSidebar)));

const html = renderSidebar();

describe("AppSidebar", () => {
  it("lists the screens in order", () => {
    const labels = [
      "Overview",
      "Budget",
      "Accounts",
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

  it.each([
    ["Overview", "/"],
    ["Budget", "/budget"],
    ["Accounts", "/accounts"],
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

  it("no longer has Quick Start or Templates", () => {
    expect(html).not.toContain("Quick Start");
    expect(html).not.toContain("Templates");
  });

  it("fetches every screen ahead on a hover, touch or focus, except Accounts", () => {
    // Accounts' bare address follows a cookie, so a copy kept by address can be
    // the wrong account.
    expect(items.filter((item) => !item.fetchAhead).map((item) => item.title)).toEqual([
      "Accounts",
    ]);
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
