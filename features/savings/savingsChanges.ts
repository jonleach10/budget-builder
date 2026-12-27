import { isIsoDate } from "@/features/fx/dates";
import { isStoredId } from "@/features/import/storedTransactions";
import type { ActionResult, WriteResult } from "@/lib/actionResult";
import { MOST_MINOR, OLDEST_DAY } from "./balanceInput";

/** What the owner says an account held at the end of a day. */
export type DayBalance = { on: string; amountMinor: number };

/** An entered balance as the screen showed it, so one that has changed since isn't replaced or deleted unseen. */
export type ShownEntry = DayBalance & { id: string };

/** "taken" means the account has a balance on that day already. */
type BalanceWrite = WriteResult | "taken";

/** The parts of the database the changes need, so tests can pass a fake. */
export type SavingsChangeStore = {
  /** Null means there's none, which is different from a failed read. */
  entry(id: string): Promise<ShownEntry | null | "failed">;
  entryOn(accountId: string, on: string): Promise<ShownEntry | null | "failed">;
  /** "missing" means the account is gone, or isn't a savings account. */
  add(accountId: string, balance: DayBalance): Promise<BalanceWrite>;
  change(id: string, balance: DayBalance): Promise<BalanceWrite>;
  remove(id: string): Promise<WriteResult>;
};

type Failure = Extract<ActionResult, { ok: false }>;

const OK: ActionResult = { ok: true };
const failure = (message: string): Failure => ({ ok: false, message });

const NOT_SAVED = failure("The balance wasn't saved. Try again.");
const NOT_DELETED = failure("The balance wasn't deleted. Try again.");
const CHANGED = failure(
  "Nothing was saved, because the balances entered for this account have changed. Check them, then try again.",
);
const DELETE_CHANGED = failure(
  "Nothing was deleted, because this balance has changed. Check it, then try again.",
);
const TAKEN = failure(
  "Nothing was saved, because that date already has a balance. Delete that one first, or enter another date.",
);
const ACCOUNT_GONE = failure(
  "Nothing was saved, because this account is no longer a savings account.",
);

/** A server action can be sent anything, so this checks more than the types do. */
function isBalance(value: unknown, newestDay: string): value is DayBalance {
  if (typeof value !== "object" || value === null) return false;
  const { on, amountMinor } = value as Partial<DayBalance>;
  return (
    typeof on === "string" &&
    isIsoDate(on) &&
    on >= OLDEST_DAY &&
    on <= newestDay &&
    Number.isSafeInteger(amountMinor) &&
    Math.abs(amountMinor ?? 0) <= MOST_MINOR
  );
}

function isShown(value: unknown): value is ShownEntry {
  if (typeof value !== "object" || value === null) return false;
  const { id, on, amountMinor } = value as Partial<ShownEntry>;
  return isStoredId(id) && typeof on === "string" && Number.isSafeInteger(amountMinor);
}

function isSame(a: DayBalance, b: DayBalance): boolean {
  return a.on === b.on && a.amountMinor === b.amountMinor;
}

export type NewBalance = {
  accountId: string;
  balance: DayBalance;
  /** The entry the dialog said this replaces, or null when it said nothing. */
  replaces: ShownEntry | null;
};

/**
 * Enters what an account held at the end of a day. A balance that day already has is
 * replaced only when the owner was shown it. Sending it again after a lost reply
 * changes nothing. `newestDay` is the last day it can be for.
 */
export async function enterBalance(
  store: SavingsChangeStore,
  { accountId, balance, replaces }: NewBalance,
  newestDay: string,
): Promise<ActionResult> {
  if (!isStoredId(accountId) || !isBalance(balance, newestDay)) return NOT_SAVED;
  if (replaces !== null && !isShown(replaces)) return NOT_SAVED;

  const stored = await store.entryOn(accountId, balance.on);
  if (stored === "failed") return NOT_SAVED;
  if (stored !== null && isSame(stored, balance)) return OK;

  if (stored === null) {
    if (replaces !== null) return CHANGED;
    return saved(await store.add(accountId, balance), { taken: CHANGED, missing: ACCOUNT_GONE });
  }
  if (replaces === null || replaces.id !== stored.id || !isSame(replaces, stored)) return CHANGED;
  return saved(await store.change(stored.id, balance), { taken: CHANGED, missing: CHANGED });
}

/** Changes an entry's day, its amount or both, once it's still what the owner was shown. */
export async function correctBalance(
  store: SavingsChangeStore,
  shown: ShownEntry,
  { balance, newestDay }: { balance: DayBalance; newestDay: string },
): Promise<ActionResult> {
  if (!isShown(shown) || !isBalance(balance, newestDay)) return NOT_SAVED;

  const stored = await store.entry(shown.id);
  if (stored === "failed") return NOT_SAVED;
  if (stored === null) return CHANGED;
  // As it is after a lost reply.
  if (isSame(stored, balance)) return OK;
  if (!isSame(stored, shown)) return CHANGED;
  return saved(await store.change(shown.id, balance), { taken: TAKEN, missing: CHANGED });
}

/** Deletes an entry that's still what the owner was shown. One that's gone already is done. */
export async function deleteBalance(
  store: SavingsChangeStore,
  shown: ShownEntry,
): Promise<ActionResult> {
  if (!isShown(shown)) return NOT_DELETED;

  const stored = await store.entry(shown.id);
  if (stored === "failed") return NOT_DELETED;
  if (stored === null) return OK;
  if (!isSame(stored, shown)) return DELETE_CHANGED;
  return (await store.remove(shown.id)) === "failed" ? NOT_DELETED : OK;
}

function saved(
  write: BalanceWrite,
  refusals: { taken: Failure; missing: Failure },
): ActionResult {
  if (write === "done") return OK;
  return write === "failed" ? NOT_SAVED : refusals[write];
}
