import { describe, expect, it, vi } from "vitest";
import { redirect } from "next/navigation";
import type { TransitionFunction } from "react";
import type { ActionResult } from "@/lib/actionResult";
import { LOGGED_OUT, LOGGED_OUT_REPLY } from "@/lib/loggedOut";
import { markOutOfStep, RELOAD_FIRST } from "@/lib/outOfStep";
import { NO_REPLY, runServerAction } from "./use-server-action";

/** Runs the transition at once, as React does, and keeps its promise to await. */
function fakeTransition() {
  const runs: Promise<unknown>[] = [];
  const start = (callback: TransitionFunction) => {
    runs.push(Promise.resolve(callback()));
  };
  return { start, settled: () => Promise.all(runs) };
}

function redirectError(): unknown {
  try {
    redirect("/login");
  } catch (error) {
    return error;
  }
  throw new Error("redirect() didn't throw");
}

describe("runServerAction", () => {
  it("applies the optimistic change inside the transition, before the action is sent", async () => {
    const steps: string[] = [];
    const transition = fakeTransition();

    runServerAction(
      transition.start,
      async () => {
        steps.push("action");
        return { ok: true } as ActionResult;
      },
      (result) => steps.push(`result ${result.ok}`),
      () => steps.push("optimistic"),
    );
    // The optimistic change and the request start in the same tick as the click.
    expect(steps).toEqual(["optimistic", "action"]);

    await transition.settled();
    expect(steps).toEqual(["optimistic", "action", "result true"]);
  });

  it("still works with no optimistic change", async () => {
    const results: ActionResult[] = [];
    const transition = fakeTransition();

    runServerAction(
      transition.start,
      async () => ({ ok: false, message: "The rule wasn't saved. Try again." }),
      (result) => results.push(result),
    );
    await transition.settled();

    expect(results).toEqual([
      { ok: false, message: "The rule wasn't saved. Try again." },
    ]);
  });

  it("gives the no-reply message when the action throws, after the optimistic change", async () => {
    const steps: string[] = [];
    const results: ActionResult[] = [];
    const transition = fakeTransition();

    runServerAction(
      transition.start,
      async () => {
        throw new TypeError("Failed to fetch");
      },
      (result) => results.push(result),
      () => steps.push("optimistic"),
    );
    await transition.settled();

    expect(steps).toEqual(["optimistic"]);
    expect(results).toEqual([NO_REPLY]);
    expect(NO_REPLY.message).toBe(
      "The server can't be reached. Check your connection and try again.",
    );
  });

  it("says the owner is logged out when the proxy refused the save for that", async () => {
    const results: ActionResult[] = [];
    const transition = fakeTransition();

    runServerAction(
      transition.start,
      async () => {
        throw new Error(LOGGED_OUT_REPLY);
      },
      (result) => results.push(result),
    );
    await transition.settled();

    expect(results).toEqual([LOGGED_OUT]);
    expect(LOGGED_OUT.message).toBe(
      "This change wasn't saved, because you're logged out. Log in, then try again here.",
    );
  });

  it("sends nothing from a page that's out of step, and says to reload at once", async () => {
    vi.stubGlobal("window", { location: { pathname: "/rules" } });
    let arrive: () => void = () => {};
    const lateReply = new Promise<void>((resolve) => (arrive = resolve));
    markOutOfStep("/rules", lateReply);
    const steps: string[] = [];
    const transition = fakeTransition();
    const save = () =>
      runServerAction(
        transition.start,
        async () => {
          steps.push("action");
          return { ok: true } as ActionResult;
        },
        (result) => steps.push(result.ok ? "saved" : result.message),
        () => steps.push("optimistic"),
      );

    expect(save()).toBe(false);
    expect(steps).toEqual([RELOAD_FIRST.message]);

    arrive();
    await lateReply;
    expect(save()).toBe(true);
    await transition.settled();
    expect(steps).toEqual([RELOAD_FIRST.message, "optimistic", "action", "saved"]);
    vi.unstubAllGlobals();
  });

  it("lets a redirect through for Next, with no result", async () => {
    const results: ActionResult[] = [];
    const transition = fakeTransition();
    const thrown = redirectError();

    runServerAction(
      transition.start,
      async () => {
        throw thrown;
      },
      (result) => results.push(result),
    );

    await expect(transition.settled()).rejects.toBe(thrown);
    expect(results).toEqual([]);
  });
});
