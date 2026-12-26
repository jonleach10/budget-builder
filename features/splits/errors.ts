export type SplitErrorCode = "bad-split" | "currency-mismatch" | "cannot-spread";

const MESSAGES: Record<SplitErrorCode, string> = {
  "bad-split": "The parts of a split transaction don't add up to it.",
  "currency-mismatch":
    "A part isn't in the currency of the transaction it belongs to.",
  "cannot-spread":
    "What's left can't be spread over these parts. They need the transaction's sign and can't be over it.",
};

/** Takes a code only, so an error can't carry a row's data. */
export class SplitError extends Error {
  readonly code: SplitErrorCode;

  constructor(code: SplitErrorCode) {
    super(MESSAGES[code]);
    this.name = "SplitError";
    this.code = code;
  }
}
