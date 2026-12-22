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
