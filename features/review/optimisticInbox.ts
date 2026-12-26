import { editedLine } from "@/features/transactions/optimisticRows";
import type { RowEdit } from "@/features/transactions/rowEdits";
import type { TransactionLine } from "@/features/transactions/transactionsScreenData";
import { keepOpenInPlace, type OpenPlace } from "./groupOrder";
import type { MerchantGroup, ReviewInbox } from "./reviewInbox";

type Categories = ReviewInbox["categories"];

/** A change the owner just sent from the Merchants tab. */
export type GroupChange =
  /** Accept: every row of the group gets a decision, so the group leaves. */
  | { kind: "accept"; key: string }
  /** Change All: every row of the group gets one label, and stays in review. */
  | { kind: "label"; key: string; label: string }
  /** Save Row from Edit Row, on one row of a group. */
  | { kind: "edit"; id: string; edit: RowEdit };

/**
 * A group as the list shows it. A `leaving` group is one being accepted: it's
 * out of the list, but kept by the screen, so if the server refuses the accept
 * it comes back as the owner left it.
 */
export type ShownGroup = MerchantGroup & { leaving?: true };

/**
 * The groups once the change is stored. Only what the screen can work out for
 * itself changes: an accepted group leaves, and a label shows on its rows.
 * Counts, totals and suggestions come from the server, so a row that Edit Row
 * decides leaves its group when the server's inbox arrives. The groups given
 * are never changed, so dropping the result is the whole undo.
 */
export function withGroupChange(
  groups: readonly ShownGroup[],
  change: GroupChange,
  categories: Categories,
): ShownGroup[] {
  switch (change.kind) {
    case "accept":
      return groups.map((group) =>
        group.key === change.key ? { ...group, leaving: true } : group,
      );
    case "label":
      return groups.map((group) =>
        group.key === change.key
          ? {
              ...group,
              rows: group.rows.map((line) =>
                editedLine(line, { label: change.label }, categories),
              ),
            }
          : group,
      );
    case "edit":
      return groups.map((group) =>
        group.rows.some(({ id }) => id === change.id)
          ? {
              ...group,
              rows: group.rows.map((line) =>
                line.id === change.id
                  ? { ...line, ...titleOf(editedLine(line, change.edit, categories)) }
                  : line,
              ),
            }
          : group,
      );
  }
}

/** One group in the Merchants list, open or not, and hidden while it's leaving. */
export type GroupItem = { group: ShownGroup; open: boolean; hidden: boolean };

/**
 * The Merchants list. With no place, the largest group is open; a place holds
 * the open group where it was opened. A leaving group is out of that order, so
 * the largest one left opens at once, as it will when the accept is stored. It
 * stays at the end, hidden, still open if it was, so a refused accept brings
 * it back with the owner's choice in place.
 */
export function groupList(
  groups: readonly ShownGroup[],
  place: OpenPlace | null | undefined,
): { items: GroupItem[]; shown: ShownGroup[] } {
  const shown = groups.filter((group) => !group.leaving);
  const openKey = place === null ? null : place?.key;
  const shownKey = shown.some(({ key }) => key === openKey)
    ? openKey
    : openKey === null
      ? null
      : shown[0]?.key;

  return {
    shown,
    items: [
      ...keepOpenInPlace(shown, place ?? null).map((group) => ({
        group,
        open: group.key === shownKey,
        hidden: false,
      })),
      ...groups
        .filter((group) => group.leaving)
        .map((group) => ({ group, open: group.key === openKey, hidden: true })),
    ],
  };
}

/** Only the title shows in a group's table, so only the title changes there. */
function titleOf({ title, bankText }: { title: string; bankText: string | null }) {
  return { title, bankText };
}

/**
 * Whether a saved edit takes a row out of review: it gets a type other than
 * Spending, or a category. A label alone, or Spending with no category, keeps
 * it in review. Matches `needsReview` for a row that isn't hidden.
 */
export function leavesReview(edit: RowEdit): boolean {
  if (typeof edit.categoryId === "string" && edit.categoryId !== "") return true;
  return edit.type !== undefined && edit.type !== null && edit.type !== "spending";
}

/**
 * The row Edit Row is open on, as it's stored now. A save that half worked can take
 * the row out of the list, so then it's the row as it was opened: the dialog stays,
 * and the owner reads what went wrong.
 */
export function openLine(
  lines: readonly TransactionLine[],
  opened: TransactionLine | null,
): TransactionLine | null {
  return lines.find(({ id }) => id === opened?.id) ?? opened;
}

/** A set of row IDs with more added, for rows that are leaving a list. */
export function withLeaving(
  ids: ReadonlySet<string>,
  more: readonly string[],
): ReadonlySet<string> {
  return new Set([...ids, ...more]);
}
