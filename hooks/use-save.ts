import { useState } from "react";
import { useServerAction, type NotAnswered } from "@/hooks/use-server-action";
import type { ActionResult } from "@/lib/actionResult";
import { markOutOfStep, NO_ANSWER } from "@/lib/outOfStep";

/** Longer than any save takes, and short enough to wait for with a form locked. */
const ANSWER_LIMIT_MS = 30_000;

/** The reply, or `NO_ANSWER` once the limit passes. A reply after that is dropped. */
export async function answerInTime<Result extends ActionResult>(
  reply: Promise<Result>,
): Promise<Result | typeof NO_ANSWER> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const limit = new Promise<typeof NO_ANSWER>((resolve) => {
    timer = setTimeout(() => resolve(NO_ANSWER), ANSWER_LIMIT_MS);
  });
  try {
    return await Promise.race([reply, limit]);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Sends a form's save, for a form that can't be used until it's answered.
 * `saving` is this save's alone: it ends with its reply, or after 30 seconds
 * with none, and then the page sends no more saves (see `markOutOfStep`).
 * `useServerAction`'s `pending` can last longer, because React holds it until
 * every save on the page has been answered.
 */
export function useSave() {
  const [saving, setSaving] = useState(false);
  const { run: send } = useServerAction();

  function run<Result extends ActionResult>(
    action: () => Promise<Result>,
    onResult: (result: Result | typeof NO_ANSWER | NotAnswered) => void,
    optimistic?: () => void,
  ) {
    const sent = send(
      async () => {
        // The page that sends it, because the owner can leave before the limit.
        const path = window.location.pathname;
        try {
          const reply = action();
          const result = await answerInTime(reply);
          if (result === NO_ANSWER) markOutOfStep(path, reply);
          return result;
        } finally {
          setSaving(false);
        }
      },
      onResult,
      optimistic,
    );
    if (sent) setSaving(true);
  }

  return { saving, run };
}
