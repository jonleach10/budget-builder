import { editsToSend, withoutSent, withoutUnchanged, type AmountEdits } from "./amountEdits";
import { checkAmount } from "./amountInput";

/**
 * Amounts typed on Budget and not saved yet, kept while the owner looks at another
 * month, view or screen. They live in this page's memory only, so a reload or a new
 * tab starts from what's stored. Written from effects and handlers alone, which
 * don't run on the server, where the memory is every visitor's.
 *
 * `stored` is each amount as the screen last had it beside what was typed, so a
 * newer one, such as from another device, isn't put back to what was typed before it.
 */
type Kept = { edits: AmountEdits; stored: AmountEdits };
type Change = (edits: AmountEdits) => AmountEdits;
type Apply = (change: Change, saved: AmountEdits) => void;

const kept = new Map<string, Kept>();
/** The screen that's showing a month and country, which holds its own edits meanwhile. */
const shown = new Map<string, Apply>();

const keyOf = (month: string, country: string) => `${month}:${country}`;

export function keepUnsaved(
  month: string,
  country: string,
  edits: AmountEdits,
  stored: AmountEdits,
): void {
  if (Object.keys(edits).length === 0) kept.delete(keyOf(month, country));
  else kept.set(keyOf(month, country), { edits, stored });
}

/** Sends the month's save results to this screen until the function it gives is called. */
export function whileShown(
  month: string,
  country: string,
  apply: Apply,
): () => void {
  const key = keyOf(month, country);
  shown.set(key, apply);
  return () => {
    if (shown.get(key) === apply) shown.delete(key);
  };
}

/**
 * Takes what a save's answer changes to the screen that shows the month now, which
 * may be a later one than sent it, or to what's kept when none does. `saved` is each
 * amount it stored, as a screen shows it.
 */
export function afterAnswer(
  month: string,
  country: string,
  change: Change,
  saved: AmountEdits = {},
): void {
  const key = keyOf(month, country);
  const apply = shown.get(key);
  if (apply) return apply(change, saved);
  const last = kept.get(key);
  if (last) keepUnsaved(month, country, change(last.edits), { ...last.stored, ...saved });
}

/** What goes back in the fields, and what doesn't because a newer amount is stored. */
export type ComingBack = { edits: AmountEdits; replaced: AmountEdits };

/**
 * `stored` is each amount as the screen has it now. Text that has been saved since,
 * or is for a category that's gone, is in neither.
 */
export function unsavedAmounts(
  month: string,
  country: string,
  stored: AmountEdits,
  currency: string,
): ComingBack {
  const last = kept.get(keyOf(month, country));
  if (last === undefined) return { edits: {}, replaced: {} };

  const minor = (text: string) => {
    const check = checkAmount(text, currency);
    return check.ok ? check.minor : undefined;
  };
  const typed = withoutUnchanged(editsToSend(last.edits, stored), stored);
  const newer = Object.fromEntries(
    Object.entries(typed).filter(([id]) => stored[id] !== last.stored[id]),
  );
  return {
    edits: withoutSent(typed, newer),
    replaced: Object.fromEntries(
      Object.entries(newer).filter(
        ([id, text]) => text.trim() !== "" && minor(text) !== minor(stored[id]),
      ),
    ),
  };
}
