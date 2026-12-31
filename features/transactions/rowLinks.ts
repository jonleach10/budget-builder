import { monthName, shortDateAsOf } from "@/features/budget/months";
import type { AccountRow } from "@/features/budget/rows";
import {
  countedAmount,
  countingLinksByRow,
  leftOver,
  type CountedMoney,
} from "@/features/reimbursements/countedAmounts";
import {
  inDollars,
  leftOverText,
  PART_USED,
  partText,
  PAYMENT_NOT_SHOWN,
  type ShownAmount,
} from "@/features/reimbursements/linkTexts";
import type { NamedLink } from "@/features/reimbursements/readLinks";
import { formatMoney, type Money } from "@/lib/money";
import { rowTitle } from "./rowTitle";
import { transactionsHref } from "./transactionsParams";

/** The other row of a link, as Edit Row lists it. */
export type LinkedLine = ShownAmount & {
  title: string;
  /** Its date and account, or null on an account that isn't shown. */
  detail: string | null;
  /** Says whether `amount` is the part this link uses, or names that part. */
  part: string;
  /** Where to see it, when it's in another month and on a shown account. */
  month: { href: string; text: string } | null;
};

/** What a row says about its reimbursements. Only links that count are here. */
export type RowLinks =
  | {
      kind: "payment";
      /** What counts of the payment, such as "$100.00". */
      counted: string;
      paidBack: LinkedLine[];
    }
  | {
      kind: "reimbursement";
      /** Empty while it waits for its payment. */
      paysBack: LinkedLine[];
      /** What no payment uses, such as "$40.00", or null when it's all used or still waiting. */
      leftOver: string | null;
      /** What the list says under the row's title. */
      notes: string[];
    };

const WAITING = "Waiting for a payment";

type NamedRow = NamedLink["payment"];

/** The names of the accounts that are shown, by ID. */
type AccountNames = ReadonlyMap<string, string>;

/** A row in a foreign currency shows its USD amount first, as the list does. */
function shownOf({ amount, base }: NamedRow, money: CountedMoney): Money {
  return amount.currency === base.currency ? money.amount : money.base;
}

/** The whole row as the list shows it, with a foreign row's own amount under the dollars. */
function wholeOf(row: NamedRow): ShownAmount {
  const foreign = row.amount.currency !== row.base.currency;
  return {
    amount: formatMoney(shownOf(row, row)),
    original: foreign ? formatMoney(row.amount) : null,
  };
}

function partOf({ amount: { currency }, baseRate }: NamedRow, minor: number) {
  return inDollars({ minor, currency }, baseRate);
}

function monthOf({ postedOn }: { postedOn: string }): string {
  return postedOn.slice(0, 7);
}

/** What names the other row, or null when its account isn't shown. */
function nameOf(other: NamedRow, month: string, accounts: AccountNames) {
  const account = accounts.get(other.accountId);
  if (account === undefined) return null;

  const otherMonth = monthOf(other);
  return {
    title: rowTitle(other).title,
    detail: `${shortDateAsOf(other.postedOn, month)} · ${account}`,
    month:
      otherMonth === month
        ? null
        : {
            href: transactionsHref(otherMonth),
            text: `Show in ${monthName(otherMonth)}`,
          },
  };
}

/**
 * Shows what came off the payment, in dollars at the payment's rate, so the parts
 * add up to what counts. The money back can show other dollars at its own rate, so
 * the euros go with them. Of a row that isn't shown, only the date and the part.
 */
function paidBackLine(link: NamedLink, month: string, accounts: AccountNames): LinkedLine {
  const { reimbursement, payment, amountMinor, countedMinor } = link;
  const cameOff = partOf(payment, countedMinor);
  const name = nameOf(reimbursement, month, accounts);
  if (name === null) {
    const title = shortDateAsOf(reimbursement.postedOn, month);
    return { title, detail: null, month: null, ...cameOff, part: PART_USED };
  }
  return {
    ...name,
    amount: cameOff.amount,
    original: cameOff.original ?? partOf(reimbursement, amountMinor).original,
    part: PART_USED,
  };
}

/** Shows the payment's own amount and the part of the reimbursement it uses. */
function paysBackLine(link: NamedLink, month: string, accounts: AccountNames): LinkedLine {
  const { payment, reimbursement, amountMinor } = link;
  const used = partOf(reimbursement, amountMinor);
  const name = nameOf(payment, month, accounts);
  if (name === null) {
    return { title: PAYMENT_NOT_SHOWN, detail: null, month: null, ...used, part: PART_USED };
  }
  return { ...name, ...wholeOf(payment), part: partText(used) };
}

function paymentLinks(
  id: string,
  links: readonly NamedLink[],
  lineOf: (link: NamedLink) => LinkedLine,
): RowLinks {
  const { payment } = links[0];
  const counted = shownOf(payment, countedAmount({ id, ...payment }, links));
  return {
    kind: "payment",
    counted: formatMoney({ ...counted, minor: Math.abs(counted.minor) }),
    paidBack: links
      .toSorted((a, b) => a.reimbursement.postedOn.localeCompare(b.reimbursement.postedOn))
      .map(lineOf),
  };
}

function reimbursementLinks(
  id: string,
  links: readonly NamedLink[],
  accounts: AccountNames,
  lineOf: (link: NamedLink) => LinkedLine,
): RowLinks {
  const kind = "reimbursement";
  if (links.length === 0) return { kind, paysBack: [], leftOver: null, notes: [WAITING] };

  const { reimbursement } = links[0];
  const left = shownOf(reimbursement, leftOver({ id, ...reimbursement }, links));
  const leftAmount = left.minor === 0 ? null : formatMoney(left);
  const notShown = links.some(({ payment }) => !accounts.has(payment.accountId));
  return {
    kind,
    paysBack: links
      .toSorted((a, b) => a.payment.postedOn.localeCompare(b.payment.postedOn))
      .map(lineOf),
    leftOver: leftAmount,
    notes: [
      ...(notShown ? [PAYMENT_NOT_SHOWN] : []),
      ...(leftAmount === null ? [] : [leftOverText(leftAmount)]),
    ],
  };
}

/**
 * Says what each row's reimbursements are, from every link and the accounts that
 * are shown. The other row can be in any month. When its account isn't shown the
 * link still counts, but nothing names the row or the account.
 */
export function rowLinksFrom(
  links: readonly NamedLink[],
  shownAccounts: readonly AccountRow[],
) {
  const linksById = countingLinksByRow(links);
  const accounts = new Map(shownAccounts.map(({ id, name }) => [id, name]));

  return (row: {
    id: string;
    type: string | null;
    hidden: boolean;
    postedOn: string;
  }): RowLinks | null => {
    if (row.hidden) return null;
    const mine = linksById.get(row.id) ?? [];
    const month = monthOf(row);

    if (row.type === "spending" && mine.length > 0) {
      return paymentLinks(row.id, mine, (link) => paidBackLine(link, month, accounts));
    }
    if (row.type !== "reimbursement") return null;
    return reimbursementLinks(row.id, mine, accounts, (link) =>
      paysBackLine(link, month, accounts),
    );
  };
}
