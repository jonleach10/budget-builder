import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { expectReports } from "@/features/monitoring/__fixtures__/expectReports";
import { fakeReporter, ignoreReports } from "@/features/monitoring/__fixtures__/fakeReporter";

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
    const { LogOutButton } = await import("./LogOutButton");
    const { AppSidebar } = await import("@/components/app-sidebar");
    const { SidebarProvider } = await import("@/components/ui/sidebar");
    renderToStaticMarkup(
      createElement(SidebarProvider, null, createElement(AppSidebar, { footer: createElement(LogOutButton) })),
    );

    expect(loaded.browserAuth).toBe(false);
  });
});

describe("logOut", () => {
  it("signs out, then leaves", async () => {
    const { logOut } = await import("./LogOutButton");
    const steps: string[] = [];
    const message = await logOut({
      loadSignOut: async () => async () => {
        steps.push("signOut");
        return { ok: true };
      },
      leave: () => steps.push("leave"),
      report: ignoreReports,
    });

    expect(message).toBeNull();
    expect(steps).toEqual(["signOut", "leave"]);
  });

  it("stays, with the sign-out's message, when signing out fails", async () => {
    const { logOut } = await import("./LogOutButton");
    const leave = vi.fn();
    const { report, reported } = fakeReporter();
    const message = await logOut({
      loadSignOut: async () => async () => ({ ok: false, message: "No connection." }),
      leave,
      report,
    });

    expect(message).toBe("No connection.");
    // signOut reports for itself.
    expectReports(reported, []);
    expect(leave).not.toHaveBeenCalled();
  });

  it("stays, with a message, when the sign-out code can't load", async () => {
    const { logOut, LOG_OUT_UNAVAILABLE } = await import("./LogOutButton");
    const leave = vi.fn();
    const { report, reported } = fakeReporter();
    const message = await logOut({
      loadSignOut: () => Promise.reject(new TypeError("SAMPLE chunk")),
      leave,
      report,
    });

    expect(message).toBe(LOG_OUT_UNAVAILABLE);
    expect(message).toBe("Log Out didn't finish. Reload the page and try again.");
    expectReports(reported, ["load-log-out"]);
    expect(leave).not.toHaveBeenCalled();
  });
});

describe("leaveForLogIn", () => {
  function fakeWindow() {
    const listeners: ((event: { persisted: boolean }) => void)[] = [];
    const location = { replace: vi.fn(), reload: vi.fn(), assign: vi.fn() };
    return {
      listeners,
      location,
      win: {
        addEventListener: (_type: "pageshow", listener: (event: { persisted: boolean }) => void) => {
          listeners.push(listener);
        },
        location,
      },
    };
  }

  it("opens Log In as a new page in place of this one, so Back can't return to it", async () => {
    const { leaveForLogIn } = await import("./LogOutButton");
    const { win, location } = fakeWindow();
    leaveForLogIn(win);

    expect(location.replace).toHaveBeenCalledWith("/login");
    expect(location.assign).not.toHaveBeenCalled();
  });

  it("reloads this page if the browser restores it from its back-forward cache", async () => {
    const { leaveForLogIn } = await import("./LogOutButton");
    const { win, listeners, location } = fakeWindow();
    leaveForLogIn(win);

    for (const listener of listeners) listener({ persisted: false });
    expect(location.reload).not.toHaveBeenCalled();

    for (const listener of listeners) listener({ persisted: true });
    expect(location.reload).toHaveBeenCalledTimes(1);
  });
});
