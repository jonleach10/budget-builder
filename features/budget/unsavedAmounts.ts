import { editsToSend, withoutSent, withoutUnchanged, type AmountEdits } from "./amountEdits";

/**
 * Amounts typed on Budget and not saved yet, kept while the owner looks at another
 * month, view or screen. They live in this page's memory only, so a reload or a new
 * tab starts from what's stored. Written from effects and handlers alone, which
 * don't run on the server, where the memory is every visitor's.
 */
const kept = new Map<string, AmountEdits>();

const keyOf = (month: string, country: string) => `${month}:${country}`;

export function keepUnsaved(month: string, country: string, edits: AmountEdits): void {
  if (Object.keys(edits).length === 0) kept.delete(keyOf(month, country));
  else kept.set(keyOf(month, country), edits);
}

/** For a save whose answer comes after the owner has left, when no screen is there to hear it. */
export function forgetSaved(month: string, country: string, sent: AmountEdits): void {
  keepUnsaved(month, country, withoutSent(kept.get(keyOf(month, country)) ?? {}, sent));
}

/**
 * What to put back in the fields. `stored` is each amount as the screen has it now,
 * so text that has been saved since, or is for a category that's gone, isn't an edit.
 */
export function unsavedAmounts(month: string, country: string, stored: AmountEdits): AmountEdits {
  const edits = kept.get(keyOf(month, country)) ?? {};
  return withoutUnchanged(editsToSend(edits, stored), stored);
}
