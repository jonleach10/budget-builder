export type ReimbursementErrorCode =
  | "payment-overfilled"
  | "reimbursement-overused"
  | "negative-side"
  | "currency-mismatch";

const MESSAGES: Record<ReimbursementErrorCode, string> = {
  "payment-overfilled":
    "The reimbursements linked to a payment add up to more than the payment.",
  "reimbursement-overused":
    "The parts of a reimbursement add up to more than the reimbursement.",
  "negative-side":
    "What's left of a payment or a reimbursement can't be below zero.",
  "currency-mismatch":
    "A reimbursement isn't in the currency of the income it's added to.",
};

/** Takes a code only, so an error can't carry a row's data. */
export class ReimbursementError extends Error {
  readonly code: ReimbursementErrorCode;

  constructor(code: ReimbursementErrorCode) {
    super(MESSAGES[code]);
    this.name = "ReimbursementError";
    this.code = code;
  }
}
