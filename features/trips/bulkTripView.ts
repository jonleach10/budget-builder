import { rowTripView, type RowTripView } from "@/features/transactions/rowTripView";
import { isThere, type RowInTrip, type RowsForTrip } from "./bulkTrip";
import {
  cantAddText,
  movesText,
  newCategoryText,
  notCountedText,
  staysText,
} from "./bulkTripTexts";
import type { RowTrip, TripChoice } from "./rowTrip";
import { dollars, rowsText } from "./tripTexts";

export type BulkTripView = {
  fields: RowTripView;
  /** What adding does to rows that are in a trip already, and which ones can't be added. */
  notes: string[];
  /** What to say under a row, by its ID. */
  rowNotes: ReadonlyMap<string, string>;
  /** Null until the rows are read, or with none to add. */
  total: { counted: string; notCounted: string | null } | null;
  canAdd: boolean;
};

/** Edit Row's two menus, but a trip has to be selected, because this can't take rows out of one. */
function fieldsFor(read: RowsForTrip | null, chosen: RowTrip | null): RowTripView {
  if (read === null) return rowTripView("loading", { type: "spending" });

  const { trip, category } = rowTripView(
    { choices: read.choices, trip: null },
    { type: "spending", trip: chosen },
  );
  const rows = read.rows.length;
  return {
    trip: trip.disabled
      ? trip
      : { ...trip, options: [{ value: "", text: "Select a Trip" }, ...trip.options.slice(1)] },
    category:
      category.disabled || rows < 2
        ? category
        : { ...category, hint: `All ${rowsText(rows)} get the trip category you select.` },
  };
}

function notesFor(
  rows: readonly RowInTrip[],
  chosen: RowTrip,
  { name, categories }: TripChoice,
): (string | null)[] {
  const inIt = rows.filter(({ trip }) => trip?.tripId === chosen.tripId);
  const staying = inIt.filter(({ trip }) => isThere(trip, chosen)).length;
  const moving = rows.filter(({ trip }) => trip !== null).length - inIt.length;
  const category = categories.find(({ id }) => id === chosen.tripCategoryId)?.name ?? "";
  return [
    movesText(moving, name),
    newCategoryText(inIt.length - staying, name, category),
    staysText(staying, name),
  ];
}

function rowNotesFor(selected: readonly string[], read: RowsForTrip): Map<string, string> {
  const names = new Map(read.choices.map(({ id, name }) => [id, name]));
  const found = new Map(read.rows.map(({ id, trip }) => [id, trip]));
  return new Map(
    selected.flatMap((id): [string, string][] => {
      const trip = found.get(id);
      if (trip === undefined) return [[id, "Can't be added"]];
      const name = trip === null ? undefined : names.get(trip.tripId);
      return name === undefined ? [] : [[id, `Now in ${name}`]];
    }),
  );
}

/** What the dialog shows for the selected rows. `read` is null until they've loaded. */
export function bulkTripView(
  selected: readonly string[],
  read: RowsForTrip | null,
  chosen: RowTrip | null,
): BulkTripView {
  const fields = fieldsFor(read, chosen);
  if (read === null) {
    return { fields, notes: [], rowNotes: new Map(), total: null, canAdd: false };
  }

  const { rows, choices, counted } = read;
  const trip = choices.find(({ id }) => id === chosen?.tripId);
  return {
    fields,
    notes: [
      ...(chosen === null || trip === undefined ? [] : notesFor(rows, chosen, trip)),
      cantAddText(selected.length - rows.length),
    ].flatMap((text) => text ?? []),
    rowNotes: rowNotesFor(selected, read),
    total:
      rows.length === 0
        ? null
        : {
            counted: dollars(counted.minor),
            notCounted: notCountedText(rows.length - counted.rows),
          },
    canAdd: trip !== undefined && rows.length > 0,
  };
}
