import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

// Records whether anything loaded the browser client's module.
const loaded = vi.hoisted(() => ({ browserAuth: false }));

vi.mock("./browserAuth", () => {
  loaded.browserAuth = true;
  return { signOut: vi.fn() };
});

vi.mock("next/navigation", () => ({ usePathname: () => "/" }));

describe("LogOutButton", () => {
  it("renders Log Out without loading Supabase's browser client", async () => {
    const { LogOutButton } = await import("./LogOutButton");
    const html = renderToStaticMarkup(createElement(LogOutButton));

    expect(html).toContain(">Log Out</button>");
    expect(loaded.browserAuth).toBe(false);
  });

  it("leaves the client out of the sidebar every app page draws", async () => {
    const { AppSidebar } = await import("@/components/app-sidebar");
    const { SidebarProvider } = await import("@/components/ui/sidebar");
    renderToStaticMarkup(createElement(SidebarProvider, null, createElement(AppSidebar)));

    expect(loaded.browserAuth).toBe(false);
  });
});
