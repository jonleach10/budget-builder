import { readAuthStage, type AuthReader, type SessionCheck } from "./readAuthStage";

/** A normal check is one or two short calls, so this is plenty. */
const SESSION_CHECK_MS = 3_000;

/** Answers that say nothing about the session: a request that took too long, and too many of them. */
const TOO_BUSY = new Set([408, 429]);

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
  const auth = connect(async (input, init) => {
    const response = await fetch(input, { ...init, signal: limit.signal });
    // Supabase's client reads most server errors as an outage, but not the ones
    // for a paused project (540) or a slow gateway (544), nor a request that took
    // too long (408) or too many of them (429). On those it would throw away an
    // expired session that's still good.
    if (response.status >= 500 || TOO_BUSY.has(response.status)) {
      throw new Error(`HTTP ${response.status}`);
    }
    return response;
  });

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
