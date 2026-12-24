import { readAuthStage, type AuthReader, type SessionCheck } from "./readAuthStage";

/** A normal check is one or two short calls, so this is plenty. */
export const SESSION_CHECK_MS = 3_000;

/**
 * Checks the session, and gives up after 3 seconds. With an expired session and
 * no answer, Supabase's client retries for about 30. The limit covers every call
 * the check makes, and stopping them is why `connect` gets its own fetch: once
 * the time is up, the client's leftover retries fail before they're sent.
 */
export async function checkSession(
  connect: (limitedFetch: typeof fetch) => AuthReader,
): Promise<SessionCheck> {
  const limit = new AbortController();
  const auth = connect((input, init) =>
    fetch(input, { ...init, signal: limit.signal }),
  );

  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<"unchecked">((resolve) => {
    timer = setTimeout(() => {
      resolve("unchecked");
      limit.abort();
    }, SESSION_CHECK_MS);
  });

  try {
    return await Promise.race([readAuthStage(auth), late]);
  } finally {
    clearTimeout(timer);
  }
}
