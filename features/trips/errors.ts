export type TripErrorCode = "unknown-trip-category" | "not-in-usd";

const MESSAGES: Record<TripErrorCode, string> = {
  "unknown-trip-category":
    "A transaction's trip category isn't one of the trip's categories.",
  "not-in-usd": "A trip's total needs every amount in USD.",
};

/** Takes a code only, so an error can't carry a row's data. */
export class TripError extends Error {
  readonly code: TripErrorCode;

  constructor(code: TripErrorCode) {
    super(MESSAGES[code]);
    this.name = "TripError";
    this.code = code;
  }
}
