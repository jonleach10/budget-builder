/** What the owner typed and hasn't saved, by category ID. A field left alone isn't in it. */
export type AmountEdits = Readonly<Record<string, string>>;

function without(edits: AmountEdits, drop: (id: string, text: string) => boolean) {
  return Object.fromEntries(
    Object.entries(edits).filter(([id, text]) => !drop(id, text)),
  );
}

/**
 * The edits after one field changes. Text put back to what the field shows
 * without it isn't an edit, so a save doesn't send a field the owner typed in
 * by mistake. While a save runs, a field has two such amounts, the stored one
 * and the one being saved, and only text that matches both is dropped.
 */
export function editAmount(
  edits: AmountEdits,
  categoryId: string,
  text: string,
  shown: readonly string[],
): AmountEdits {
  return shown.every((amount) => amount === text.trim())
    ? without(edits, (id) => id === categoryId)
    : { ...edits, [categoryId]: text };
}

/** The edits left after a save: any typed or changed again since it was sent. */
export function withoutSent(edits: AmountEdits, sent: AmountEdits): AmountEdits {
  return without(edits, (id, text) => sent[id] === text);
}

/**
 * The edits left after a save that failed. Text typed while it ran may match
 * what's stored, which is all the field shows again now, so it isn't an edit.
 * `stored` is each amount as the screen had it when the save was sent, blank
 * for none.
 */
export function withoutUnchanged(edits: AmountEdits, stored: AmountEdits): AmountEdits {
  return without(edits, (id, text) => stored[id] === text.trim());
}

/**
 * The edits a save sends. One for a category that has left the screen, such as
 * one deleted on another device, would make the database refuse them all.
 */
export function editsToSend(edits: AmountEdits, stored: AmountEdits): AmountEdits {
  return without(edits, (id) => !Object.hasOwn(stored, id));
}

/** What was typed for categories that have left the screen, so it can say so. */
export function goneEdits(edits: AmountEdits, stored: AmountEdits): AmountEdits {
  return without(edits, (id, text) => Object.hasOwn(stored, id) || text.trim() === "");
}
