import { inPositionOrder, moveWithin, nextPosition, type Direction } from "@/lib/ordering";
import { validateCategoryName, type CategoryRow } from "./categories";

/** A change the owner just made, shown before the server answers. */
export type CategoryChange =
  | { kind: "add"; name: string }
  | { kind: "rename"; id: string; name: string }
  | { kind: "move"; id: string; direction: Direction }
  | { kind: "delete"; id: string };

/**
 * A row of the list. `pending` marks a category that's still being added: it
 * has no stored ID yet, so its buttons wait for the server.
 */
export type ShownCategory = CategoryRow & { pending?: true };

/**
 * The list as it will be once the change is stored, worked out the way the
 * server does it. A change the server would refuse (a blank or taken name, a
 * category that's gone) leaves the list as it is, so nothing shows that won't
 * be stored. The rows given are never changed, so dropping the result is the
 * whole undo.
 */
export function withCategoryChange(
  rows: readonly ShownCategory[],
  change: CategoryChange,
): ShownCategory[] {
  switch (change.kind) {
    case "add": {
      const check = validateCategoryName(change.name, rows);
      if (!check.ok) return [...rows];
      return [
        ...rows,
        {
          id: `pending:${check.name}`,
          name: check.name,
          position: nextPosition(rows),
          pending: true,
        },
      ];
    }
    case "rename": {
      if (!rows.some(({ id }) => id === change.id)) return [...rows];
      const check = validateCategoryName(change.name, rows, change.id);
      if (!check.ok) return [...rows];
      return rows.map((row) =>
        row.id === change.id ? { ...row, name: check.name } : row,
      );
    }
    case "move": {
      const moved = new Map(
        moveWithin(rows, change.id, change.direction).map(({ id, position }) => [
          id,
          position,
        ]),
      );
      return inPositionOrder(
        rows.map((row) =>
          moved.has(row.id) ? { ...row, position: moved.get(row.id) ?? row.position } : row,
        ),
      );
    }
    case "delete":
      return rows.filter(({ id }) => id !== change.id);
  }
}
