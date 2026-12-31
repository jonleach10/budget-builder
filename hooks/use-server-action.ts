import { useTransition, type TransitionStartFunction } from "react";
import { unstable_rethrow } from "next/navigation";
import type { ActionResult } from "@/lib/actionResult";
import { isLoggedOut, LOGGED_OUT } from "@/lib/loggedOut";
import { isOutOfStep, RELOAD_FIRST } from "@/lib/outOfStep";

export const NO_REPLY = {
  ok: false,
  message: "The server can't be reached. Check your connection and try again.",
} as const;

/** The results that don't come from the action itself. */
export type NotAnswered = typeof NO_REPLY | typeof RELOAD_FIRST | typeof LOGGED_OUT;

/**
 * Runs a server action in a transition, and always ends with a result the
 * screen can show. `optimistic` runs first, inside the same transition, so a
 * `useOptimistic` update it makes shows at once and lasts until the server has
 * answered and its re-render has arrived. A failure needs no undo: React drops
 * the optimistic state, and the screen shows what the server sent.
 *
 * Gives whether it was sent. On a page that's out of step it isn't, and the
 * result, at once, is `RELOAD_FIRST`.
 */
export function runServerAction<Result extends ActionResult>(
  startTransition: TransitionStartFunction,
  action: () => Promise<Result>,
  onResult: (result: Result | NotAnswered) => void,
  optimistic?: () => void,
): boolean {
  if (isOutOfStep()) {
    onResult(RELOAD_FIRST);
    return false;
  }
  startTransition(async () => {
    optimistic?.();
    try {
      onResult(await action());
    } catch (error) {
      // A session that ends inside the action arrives as a redirect, which Next has to
      // handle. One that had ended before it is refused by the proxy. Anything else
      // means the action never answered.
      unstable_rethrow(error);
      onResult(isLoggedOut(error) ? LOGGED_OUT : NO_REPLY);
    }
  });
  return true;
}

/** Runs a server action and always ends with a result the screen can show. */
export function useServerAction() {
  const [pending, startTransition] = useTransition();

  function run<Result extends ActionResult>(
    action: () => Promise<Result>,
    onResult: (result: Result | NotAnswered) => void,
    optimistic?: () => void,
  ): boolean {
    return runServerAction(startTransition, action, onResult, optimistic);
  }

  return { pending, run };
}
