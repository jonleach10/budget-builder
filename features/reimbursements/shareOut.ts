import { convertAtRates } from "@/features/fx/convertMoney";
import { sumMinor, type Money } from "@/lib/money";
import type { ReimbursementLink } from "./countedAmounts";
import { ReimbursementError } from "./errors";
import { linkFor } from "./linkFor";

type PaymentToShare = {
  id: string;
  postedOn: string;
  /** What's left to pay back, zero or more, in the payment's currency. */
  room: Money;
  /** The payment's locked rate. */
  rate: string;
};

type SharedLink = Pick<
  ReimbursementLink,
  "paymentId" | "amountMinor" | "countedMinor"
>;

type Share = { part: number; remainder: bigint };

/** Oldest first, then by ID, so the same payments always share the same way. */
function oldestFirst(a: PaymentToShare, b: PaymentToShare): number {
  if (a.postedOn !== b.postedOn) return a.postedOn < b.postedOn ? -1 : 1;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

/**
 * Shares an amount by each payment's need, rounded down. The minor units still
 * to give go one each to the largest remainders, the oldest payment first on a
 * tie, so the parts add up to the amount.
 */
function partsByNeed(
  available: number,
  needs: readonly number[],
  payments: readonly PaymentToShare[],
): number[] {
  // The product can be past what a number holds exactly.
  const total = BigInt(sumMinor(needs));
  const shares = needs.map((need): Share => {
    const product = BigInt(available) * BigInt(need);
    return { part: Number(product / total), remainder: product % total };
  });

  const toGive = available - sumMinor(shares.map(({ part }) => part));
  const getsOne = new Set(
    shares
      .map(({ remainder }, index) => ({ remainder, index }))
      .sort((a, b) => {
        if (a.remainder !== b.remainder) return a.remainder > b.remainder ? -1 : 1;
        return oldestFirst(payments[a.index], payments[b.index]);
      })
      .slice(0, toGive)
      .map(({ index }) => index),
  );
  return shares.map(({ part }, index) => (getsOne.has(index) ? part + 1 : part));
}

/**
 * The links to start from when one reimbursement covers several payments. It
 * fills them all if it can. Otherwise each gets a part in proportion to what's
 * left of it, by value, as payments can be in two currencies.
 *
 * The links keep the payments' order. A part that rounds to nothing makes no
 * link, so its money stays left over.
 */
export function shareOut(
  available: Money,
  rate: string,
  payments: readonly PaymentToShare[],
): { links: SharedLink[]; leftOver: Money } {
  if (available.minor < 0 || payments.some(({ room }) => room.minor < 0)) {
    throw new ReimbursementError("negative-side");
  }

  const needs = payments.map(
    (payment) =>
      convertAtRates(payment.room, payment.rate, rate, available.currency).minor,
  );
  const parts =
    sumMinor(needs) <= available.minor
      ? needs
      : partsByNeed(available.minor, needs, payments);

  const links = payments.flatMap(({ id, room, rate: paymentRate }, index) => {
    const made = linkFor({
      room,
      paymentRate,
      available: { minor: parts[index], currency: available.currency },
      reimbursementRate: rate,
    });
    return made === null ? [] : [{ paymentId: id, ...made }];
  });

  const used = sumMinor(links.map(({ amountMinor }) => amountMinor));
  return {
    links,
    leftOver: { minor: available.minor - used, currency: available.currency },
  };
}
