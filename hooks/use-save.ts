import { useState } from "react";
import { NO_REPLY, useServerAction } from "@/hooks/use-server-action";
import type { ActionResult } from "@/lib/actionResult";

/** Longer than any save takes, and short enough to wait for with a form locked. */
const ANSWER_LIMIT_MS = 30_000;

export const NO_ANSWER = {
  ok: false,
  message:
    "The server hasn't answered, so this change may still be saved. Reload the page to check.",
} as const;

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
 * with none. `useServerAction`'s `pending` can last longer, because React holds
 * it until every save on the page has been answered.
 */
export function useSave() {
  const [saving, setSaving] = useState(false);
  const { run: send } = useServerAction();

  function run<Result extends ActionResult>(
    action: () => Promise<Result>,
    onResult: (result: Result | typeof NO_ANSWER | typeof NO_REPLY) => void,
    optimistic?: () => void,
  ) {
    setSaving(true);
    send(
      async () => {
        try {
          return await answerInTime(action());
        } finally {
          setSaving(false);
        }
      },
      onResult,
      optimistic,
    );
  }

  return { saving, run };
}
