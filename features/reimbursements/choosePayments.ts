import { checkAmount } from "@/features/budget/amountInput";
import { currencyFor } from "@/features/budget/budget";
import { forTextMatch } from "@/features/categorize/text";
import { convertAtRates, convertMoney } from "@/features/fx/convertMoney";
import type { LinkedLine } from "@/features/transactions/rowLinks";
import type { RowTitle } from "@/features/transactions/rowTitle";
import { formatMoney, formatPlainAmount, sumMinor, type Money } from "@/lib/money";
import type { LinkPart } from "./countedAmounts";
import { linkFor } from "./linkFor";
import {
  inDollars,
  PART_USED,
  partText,
  PAYMENT_NOT_SHOWN,
  type ShownAmount,
} from "./linkTexts";
import { shareOut } from "./shareOut";

/** A payment the owner can choose, with what the browser needs to work out its part. */
export type PaymentToChoose = {
  id: string;
  postedOn: string;
  /** Null on an account that isn't shown. Only a payment already linked can be. */
  shown: (RowTitle & ShownAmount & { detail: string }) | null;
  /** The whole payment, above zero, in its own currency. */
  total: Money;
  /** What's left to pay back, above zero. */
  room: Money;
  /**
   * What counts of it without this reimbursement. More than `room` while a hidden
   * reimbursement holds a part.
   */
  counted: Money;
  rate: string;
  /** Posted earlier than a suggested payment can. */
  old: boolean;
};

/** What the owner has done in Choose Payment. */
export type PaymentChoice = {
  selected: readonly string[];
  /** Each part typed by hand, as text, by payment. The rest are shared out. */
  typed: Readonly<Record<string, string>>;
};

/** A trip, and its payments with something left to pay back. */
export type TripPayments = {
  id: string;
  name: string;
  paymentIds: readonly string[];
  /** How many more are on accounts that aren't shown, and can't be selected. */
  notShown: number;
  /** How many split charges have a part in the trip. None of them can be paid back. */
  splits: number;
};

export type PaymentsToChoose = {
  reimbursement: RowTitle & {
    detail: string;
    /** As the list shows it. The parts are in its own currency, as `amount` is. */
    shown: ShownAmount;
    amount: Money;
    rate: string;
  };
  /** The suggested ones first, best first, then every other one, newest first. */
  payments: readonly PaymentToChoose[];
  suggested: number;
  /** The trips whose payments can all be selected in one step. */
  trips: readonly TripPayments[];
  /** What to open with: the stored parts, where their payments still fit. */
  start: PaymentChoice;
  /** How many stored links `start` leaves out, because their payment no longer fits. */
  unfit: number;
};

export type PaymentsResult =
  | { ok: true; payments: PaymentsToChoose }
  | { ok: false; message: string };

type Choosable = Omit<PaymentsToChoose, "start" | "unfit" | "trips">;

/** A selected payment and its part, as the dialog shows them. */
export type ChosenPart = {
  payment: PaymentToChoose;
  /** What the Part field holds, in the reimbursement's currency. */
  text: string;
  edited: boolean;
  error: string | null;
  /** What's left of the payment to count, in words, or why it gets no part. */
  counts: string | null;
  link: LinkPart | null;
};

export type ChosenPayments = {
  parts: ChosenPart[];
  linked: Money;
  /** Null while the parts add up to more than the reimbursement. */
  leftOver: Money | null;
  /** Says by how much they do. */
  over: string | null;
  /** What to save, or null while something has to be corrected first. */
  links: LinkPart[] | null;
};

const NO_PART = "Enter an amount above 0.00, or clear this payment.";
const NOTHING_LEFT = "Nothing is left to share, so this payment isn't linked.";

type TypedPart = { minor: number; link: LinkPart | null; error: string | null };

function typedPart(
  { id, room, rate }: PaymentToChoose,
  text: string,
  { amount, rate: reimbursementRate }: PaymentsToChoose["reimbursement"],
): TypedPart {
  const { currency } = amount;
  const typed = checkAmount(text, currency);
  if (!typed.ok) return { minor: 0, link: null, error: typed.message };

  const minor = typed.minor ?? 0;
  const most = convertAtRates(room, rate, reimbursementRate, currency);
  if (minor > most.minor) {
    const error = `Enter ${formatMoney(most)} or less, which is what's left to pay back.`;
    return { minor, link: null, error };
  }
  const made = linkFor({
    room,
    paymentRate: rate,
    available: { minor, currency },
    reimbursementRate,
  });
  return made === null
    ? { minor, link: null, error: NO_PART }
    : { minor, link: { paymentId: id, ...made }, error: null };
}

function countsText(
  { shown, total, room, counted, rate }: PaymentToChoose,
  link: LinkPart | null,
) {
  if (link === null) return NOTHING_LEFT;
  if (shown === null) return null;

  const left = { minor: counted.minor - link.countedMinor, currency: counted.currency };
  const dollars = currencyFor("US");
  const inUsd =
    left.currency === dollars ? "" : `, ${formatMoney(convertMoney(left, rate, dollars))}`;
  const fills = link.countedMinor === room.minor ? "Fills it. " : "";
  return `${fills}Counts ${formatMoney(left)} of ${formatMoney(total)}${inUsd}`;
}

/**
 * The parts for what's selected. A part typed by hand stays as typed, and the
 * others share what those leave, by what's left of each payment.
 */
export function chosenPayments(
  { reimbursement, payments }: Choosable,
  { selected, typed }: PaymentChoice,
): ChosenPayments {
  const { amount, rate } = reimbursement;
  const { currency } = amount;
  const chosen = payments.filter(({ id }) => selected.includes(id));

  const byHand = new Map(
    chosen.flatMap((payment): [string, TypedPart][] => {
      const text = typed[payment.id];
      return text === undefined
        ? []
        : [[payment.id, typedPart(payment, text, reimbursement)]];
    }),
  );
  const typedMinor = sumMinor([...byHand.values()].map(({ minor }) => minor));
  const { links: shares } = shareOut(
    { minor: Math.max(amount.minor - typedMinor, 0), currency },
    rate,
    chosen.filter(({ id }) => !byHand.has(id)),
  );
  const shareOf = new Map(shares.map((link) => [link.paymentId, link]));

  const parts = chosen.map((payment): ChosenPart => {
    const hand = byHand.get(payment.id);
    if (hand !== undefined) {
      const { link, error } = hand;
      const counts = error === null ? countsText(payment, link) : null;
      return { payment, text: typed[payment.id], edited: true, error, counts, link };
    }
    const link = shareOf.get(payment.id) ?? null;
    const text = formatPlainAmount({ minor: link?.amountMinor ?? 0, currency });
    return { payment, text, edited: false, error: null, counts: countsText(payment, link), link };
  });

  const linkedMinor = sumMinor([
    typedMinor,
    ...shares.map(({ amountMinor }) => amountMinor),
  ]);
  const left = { minor: amount.minor - linkedMinor, currency };
  const tooMuch = left.minor < 0;
  return {
    parts,
    linked: { minor: linkedMinor, currency },
    leftOver: tooMuch ? null : left,
    over: tooMuch
      ? `The parts add up to ${formatMoney({ minor: -left.minor, currency })} more than the reimbursement. Lower a part.`
      : null,
    links:
      tooMuch || parts.some(({ error }) => error !== null)
        ? null
        : parts.flatMap(({ link }) => (link === null ? [] : [link])),
  };
}

/**
 * What to open with for links that are stored already. A payment that can't be
 * paid back any more is left out. A part that no longer fits is shared out again,
 * and so is every part when the stored ones are what sharing gives. A part that
 * takes all that's left is too, because what's left can convert to 1 less than it.
 */
export function choiceFrom(data: Choosable, stored: readonly LinkPart[]): PaymentChoice {
  const { currency } = data.reimbursement.amount;
  const roomOf = new Map(data.payments.map(({ id, room }) => [id, room.minor]));
  const kept = stored.filter(({ paymentId }) => roomOf.has(paymentId));

  const asShared = { selected: kept.map(({ paymentId }) => paymentId), typed: {} };
  const shares = new Map(
    chosenPayments(data, asShared).parts.map(({ payment, link }) => [
      payment.id,
      link?.amountMinor,
    ]),
  );
  if (kept.every((link) => shares.get(link.paymentId) === link.amountMinor)) return asShared;

  return {
    ...asShared,
    typed: Object.fromEntries(
      kept
        .filter(({ paymentId, countedMinor }) => countedMinor < (roomOf.get(paymentId) ?? 0))
        .map(({ paymentId, amountMinor }) => [
          paymentId,
          formatPlainAmount({ minor: amountMinor, currency }),
        ]),
    ),
  };
}

/** Selects a payment, or clears it and forgets its typed part. */
export function withPayment(
  { selected, typed }: PaymentChoice,
  id: string,
  on: boolean,
): PaymentChoice {
  const others = selected.filter((other) => other !== id);
  return {
    selected: on ? [...others, id] : others,
    typed: Object.fromEntries(Object.entries(typed).filter(([other]) => other !== id)),
  };
}

/**
 * Selects every payment of a trip that has something left to pay back. What was
 * selected before stays, so a payment already linked isn't dropped unseen.
 */
export function withTripPayments(
  { selected, typed }: PaymentChoice,
  { paymentIds }: Pick<TripPayments, "paymentIds">,
): PaymentChoice {
  return { selected: [...new Set([...selected, ...paymentIds])], typed };
}

/** What the step will do, and what it leaves out. */
export function tripStepText({
  notShown,
  splits,
}: Pick<TripPayments, "notShown" | "splits">): string {
  const sentences = [
    "Every payment in the trip with something left to pay back is selected, and the reimbursement is shared across them.",
  ];
  if (notShown > 0) {
    sentences.push(
      notShown === 1
        ? "1 payment on a hidden account isn't selected."
        : `${notShown.toLocaleString("en-US")} payments on hidden accounts aren't selected.`,
    );
  }
  if (splits > 0) {
    sentences.push(
      splits === 1
        ? "1 split charge isn't selected, because it can't be paid back."
        : `${splits.toLocaleString("en-US")} split charges aren't selected, because they can't be paid back.`,
    );
  }
  return sentences.join(" ");
}

/** What the step just did. The list under it can hold payments of no trip too. */
export function tripSelectedText({
  name,
  paymentIds: { length },
}: Pick<TripPayments, "name" | "paymentIds">): string {
  return length === 1
    ? `1 payment in ${name} is selected.`
    : `${length.toLocaleString("en-US")} payments in ${name} are selected.`;
}

/** How many payments the dialog lists at once, beside the selected ones. */
const LISTED = 8;

const NONE_SUGGESTED =
  "No payments fit. Search for any payment, or leave this row as a reimbursement.";
const COUNTS_MEANWHILE = "It counts as income until you choose a payment.";
const NONE_ELSE_SUGGESTED = "No other payments fit. Search for any payment.";
const NONE_FOUND = "No payments match. One that was paid back in full isn't listed.";

/** Says what the list holds, and how to see the rest of a long one. */
function captionFor(
  found: number,
  searching: boolean,
  { anySelected, hidden }: { anySelected: boolean; hidden: boolean },
): string {
  if (found === 0 && searching) return NONE_FOUND;
  if (found === 0 && anySelected) return NONE_ELSE_SUGGESTED;
  if (found === 0) return hidden ? NONE_SUGGESTED : `${NONE_SUGGESTED} ${COUNTS_MEANWHILE}`;

  const list = searching
    ? "Payments that match, newest first."
    : "Suggested: payments from the 90 days before, best match first.";
  if (found <= LISTED) return list;
  const how = searching ? "Type more to narrow them." : "Search for any other payment.";
  return `${list} Showing ${LISTED} of ${found.toLocaleString("en-US")}. ${how}`;
}

/**
 * The payments to list: the suggested ones, or with a search every one that
 * matches, newest first. A selected one is always listed, so the parts on screen
 * add up. It keeps its place, or comes first when it has none. `hidden` says the
 * reimbursement is or will be hidden, so it counts as no income.
 */
export function listedPayments(
  { payments, suggested }: Choosable,
  selected: readonly string[],
  search: string,
  hidden = false,
): { listed: PaymentToChoose[]; caption: string } {
  const term = forTextMatch(search.trim());
  const found =
    term === ""
      ? payments.slice(0, suggested)
      : payments
          .filter(({ shown }) =>
            [shown?.title, shown?.bankText].some(
              (text) => text != null && forTextMatch(text).includes(term),
            ),
          )
          .toSorted((a, b) => b.postedOn.localeCompare(a.postedOn));
  const first = found.slice(0, LISTED);
  const inList = new Set(first.map(({ id }) => id));
  const others = payments.filter(({ id }) => selected.includes(id) && !inList.has(id));
  return {
    listed: [...others, ...first],
    caption: captionFor(found.length, term !== "", { anySelected: selected.length > 0, hidden }),
  };
}

/** What Choose Payment hands back to Edit Row, which stores it with the row. */
export type HandedBack = {
  choice: PaymentChoice;
  links: LinkPart[];
  /** As Pays Back lists stored ones. */
  lines: LinkedLine[];
  /** What no payment uses, in dollars, or null when it's all used or none is chosen. */
  leftOver: string | null;
};

function lineFor({ shown }: PaymentToChoose, part: ShownAmount): LinkedLine {
  return shown === null
    ? { title: PAYMENT_NOT_SHOWN, detail: null, month: null, ...part, part: PART_USED }
    : {
        title: shown.title,
        detail: shown.detail,
        // It isn't stored yet, so leaving for another month would lose it.
        month: null,
        amount: shown.amount,
        original: shown.original,
        part: partText(part),
      };
}

/** Null while the parts can't be saved. */
export function handBack(data: Choosable, choice: PaymentChoice): HandedBack | null {
  const { amount, rate } = data.reimbursement;
  const { parts, links, leftOver } = chosenPayments(data, choice);
  if (links === null || leftOver === null) return null;

  return {
    choice,
    links,
    lines: parts
      .toSorted((a, b) => a.payment.postedOn.localeCompare(b.payment.postedOn))
      .flatMap(({ payment, link }) => {
        if (link === null) return [];
        const part = { minor: link.amountMinor, currency: amount.currency };
        return [lineFor(payment, inDollars(part, rate))];
      }),
    leftOver:
      links.length === 0 || leftOver.minor === 0
        ? null
        : inDollars(leftOver, rate).amount,
  };
}
