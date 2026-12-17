import { convertAtRates } from "@/features/fx/convertMoney";
import type { Money } from "@/lib/money";
import type { ReimbursementLink } from "./countedAmounts";
import { ReimbursementError } from "./errors";

export type LinkSides = {
  /** What's left to pay back on the payment, zero or more, in its currency. */
  room: Money;
  paymentRate: string;
  /** What's left to use of the reimbursement, zero or more, in its currency. */
  available: Money;
  reimbursementRate: string;
};

/**
 * The largest link the two sides allow, or null when there's nothing to link.
 *
 * A link that fills its payment takes exactly what's left of it and works the
 * reimbursement's part out backwards. Converting forwards can miss what's left
 * by 1, and a payment paid back in full has to count as zero.
 */
export function linkFor({
  room,
  paymentRate,
  available,
  reimbursementRate,
}: LinkSides): Pick<ReimbursementLink, "amountMinor" | "countedMinor"> | null {
  if (room.minor < 0 || available.minor < 0) {
    throw new ReimbursementError("negative-side");
  }

  const toFill = convertAtRates(
    room,
    paymentRate,
    reimbursementRate,
    available.currency,
  ).minor;
  const made =
    toFill <= available.minor
      ? { amountMinor: toFill, countedMinor: room.minor }
      : {
          amountMinor: available.minor,
          countedMinor: convertAtRates(
            available,
            reimbursementRate,
            paymentRate,
            room.currency,
          ).minor,
        };

  // The links table refuses a part of zero, so that money stays left over.
  return made.amountMinor === 0 || made.countedMinor === 0 ? null : made;
}
