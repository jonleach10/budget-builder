/** Long enough for a slow connection. The form can be used meanwhile. */
const LIMIT_MS = 15_000;

/**
 * What one of the app's own addresses answers, for a form that reads as it opens.
 * Null when it can't be read, when no answer has come within 15 seconds, or when an
 * expired session sends the request to log in. `closed` stops it.
 */
export async function readForForm<Reply>(
  address: string,
  closed: AbortSignal,
): Promise<Reply | null> {
  const request = new AbortController();
  const stop = () => request.abort();
  const limit = setTimeout(stop, LIMIT_MS);
  closed.addEventListener("abort", stop);
  try {
    const reply = await fetch(address, { signal: request.signal, redirect: "error" });
    return reply.ok ? ((await reply.json()) as Reply) : null;
  } catch {
    return null;
  } finally {
    clearTimeout(limit);
    closed.removeEventListener("abort", stop);
  }
}
