"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { reportInBrowser } from "@/features/monitoring/reportInBrowser";
import type { Reporter } from "@/features/monitoring/reporter";
import { AuthError } from "./AuthCard";
import { LoginError } from "./loginError";
import type { AuthResult } from "./mfa";
import { LOGIN_PATH } from "./routeFor";

/** Shown when the code that logs out can't be fetched, such as offline or after an update. */
export const LOG_OUT_UNAVAILABLE = "Log Out didn't finish. Reload the page and try again.";

type LeavingWindow = {
  addEventListener: (
    type: "pageshow",
    listener: (event: { persisted: boolean }) => void,
  ) => void;
  location: { replace: (url: string) => void; reload: () => void };
};

/**
 * Opens Log In as a new page, which drops every screen the app kept in memory,
 * and replaces this history entry, so Back doesn't return to it. If the browser
 * still restores this page from its back-forward cache, it reloads, and the
 * signed-out reload goes to Log In.
 */
export function leaveForLogIn(win: LeavingWindow): void {
  win.addEventListener("pageshow", (event) => {
    if (event.persisted) win.location.reload();
  });
  win.location.replace(LOGIN_PATH);
}

export type LogOutDeps = {
  /** Loaded on click, so Supabase's browser client stays out of every app page's JavaScript. */
  loadSignOut: () => Promise<() => Promise<AuthResult>>;
  leave: () => void;
  /** Hears about code that can't be loaded. `signOut` reports for itself. */
  report: Reporter;
};

const BROWSER: LogOutDeps = {
  loadSignOut: async () => (await import("./browserAuth")).signOut,
  leave: () => leaveForLogIn(window),
  report: reportInBrowser,
};

/** Logs out and leaves, or returns the message to show under the button. */
export async function logOut(deps: LogOutDeps = BROWSER): Promise<string | null> {
  let signOut: () => Promise<AuthResult>;
  try {
    signOut = await deps.loadSignOut();
  } catch {
    deps.report(new LoginError("load-log-out"));
    return LOG_OUT_UNAVAILABLE;
  }

  const result = await signOut();
  if (!result.ok) return result.message;
  deps.leave();
  return null;
}

export function LogOutButton() {
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function handleLogOut() {
    setPending(true);
    setError(null);

    const message = await logOut();
    // With no message the page is leaving, so the button stays on Logging Out.
    if (message === null) return;
    setError(message);
    setPending(false);
  }

  return (
    <div className="space-y-2">
      <AuthError message={error} />
      <Button
        type="button"
        variant="outline"
        className="w-full"
        disabled={pending}
        onClick={handleLogOut}
      >
        {pending ? "Logging Out..." : "Log Out"}
      </Button>
    </div>
  );
}
