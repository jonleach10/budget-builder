import { isCurrencyCode } from "./convertMoney";
import { isIsoDate } from "./dates";
import { FxError } from "./errors";
import type { RatesByDate } from "./findRate";
import { ratesServiceUrl } from "./ratesAddress";

// A hanging rate service would otherwise run until the host stops the function.
const REQUEST_TIMEOUT_MS = 8_000;

export type FetchRatesOptions = {
  from: string;
  to: string;
  base: string;
  target: string;
  fetch: typeof globalThis.fetch;
};

/**
 * Turns a JSON number into text with no arithmetic, using the shortest digits
 * that identify it. String() switches to e-notation for very small or very
 * large numbers, which isn't a decimal string, so that form is spelled out.
 */
function toDecimalString(rate: number): string {
  const text = String(rate);
  const [mantissa, exponentText] = text.split("e");
  if (exponentText === undefined) return text;

  const [whole, fraction = ""] = mantissa.split(".");
  const exponent = Number(exponentText);
  if (exponent < 0) return `0.${"0".repeat(-exponent - 1)}${whole}${fraction}`;
  return (whole + fraction).padEnd(exponent + 1, "0");
}

/**
 * Reads one row of the v2 response, an array of { date, base, quote, rate }.
 * The date isn't held to the requested range: a range that starts on a day with
 * no rate comes back with the last rate before it.
 */
function readRow(
  row: unknown,
  base: string,
  target: string,
): [date: string, rate: string] {
  if (typeof row !== "object" || row === null) {
    throw new FxError("unexpected-response");
  }

  const { date, base: rowBase, quote, rate } = row as Record<string, unknown>;
  if (
    typeof date !== "string" ||
    !isIsoDate(date) ||
    rowBase !== base ||
    quote !== target ||
    typeof rate !== "number" ||
    !Number.isFinite(rate) ||
    rate <= 0
  ) {
    throw new FxError("unexpected-response");
  }

  return [date, toDecimalString(rate)];
}

async function requestRates(
  url: string,
  signal: AbortSignal,
  base: string,
  target: string,
  fetch: typeof globalThis.fetch,
): Promise<RatesByDate> {
  // Both catches drop the original error, whose message can hold response text.
  let response: Response;
  try {
    response = await fetch(url, { signal });
  } catch {
    throw new FxError("request-failed");
  }
  if (!response.ok) throw new FxError("request-failed");

  let body: unknown;
  try {
    body = await response.json();
  } catch {
    throw new FxError("unexpected-response");
  }
  if (!Array.isArray(body)) throw new FxError("unexpected-response");

  return Object.fromEntries(body.map((row) => readRow(row, base, target)));
}

/**
 * Rate requests carry dates and currency codes, never anything from a row. They
 * go to the ECB provider unless `FX_RATES_URL` names a loopback stand-in; any
 * other setting is refused before anything is sent.
 */
export async function fetchRates({
  from,
  to,
  base,
  target,
  fetch,
}: FetchRatesOptions): Promise<RatesByDate> {
  if (
    !isIsoDate(from) ||
    !isIsoDate(to) ||
    !isCurrencyCode(base) ||
    !isCurrencyCode(target)
  ) {
    throw new FxError("bad-request");
  }

  const serviceUrl = ratesServiceUrl(process.env.FX_RATES_URL);
  const query = new URLSearchParams({ from, to, base, quotes: target });

  // The race fails on time even if the fetch ignores the signal or the body
  // stalls, and the abort stops the request itself.
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timedOut = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(new FxError("request-failed"));
      controller.abort();
    }, REQUEST_TIMEOUT_MS);
  });

  try {
    return await Promise.race([
      requestRates(
        `${serviceUrl}?${query}`,
        controller.signal,
        base,
        target,
        fetch,
      ),
      timedOut,
    ]);
  } finally {
    clearTimeout(timer);
  }
}
