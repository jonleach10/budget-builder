import type { RowTrip, RowTrips, RowTripsRead, TripChoice } from "@/features/trips/rowTrip";
import type { RowForm } from "./rowEditForm";

type Option = { value: string; text: string };

/** One of the two menus, and what it says under it. It can't be used without a choice to make. */
type Field = { value: string; options: Option[]; disabled: boolean; hint: string | null };

export type RowTripView = { trip: Field; category: Field };

const NO_TRIP: Option = { value: "", text: "No Trip" };
const NO_CATEGORY: Option = { value: "", text: "No Trip Category" };
const UNREAD =
  "Trips can't be loaded, so this row keeps its trip. To change it, close the row, then open it again.";

const toOption = ({ id, name }: { id: string; name: string }): Option => ({
  value: id,
  text: name,
});

function closed(option: Option, hint: string | null): Field {
  return { value: "", options: [option], disabled: true, hint };
}

function tripHint(
  { trip: stored, mayHaveLeft = false, choices }: RowTrips,
  chosen: TripChoice | undefined,
  type: RowForm["type"],
): string | null {
  const before = choices.find(({ id }) => id === stored?.tripId);
  if (before !== undefined && before !== chosen) {
    return mayHaveLeft
      ? `If this row is still in ${before.name}, saving moves it out.`
      : `Saving moves this row out of ${before.name}.`;
  }
  return chosen !== undefined && type !== "spending"
    ? "Only Spending rows count in a trip's total."
    : null;
}

function categoryField(trip: RowTrip | null, chosen: TripChoice | undefined): Field {
  if (chosen === undefined) return closed(NO_CATEGORY, "Select a trip first.");
  if (chosen.categories.length === 0) {
    return closed(NO_CATEGORY, "This trip has no trip categories.");
  }
  return {
    value: trip?.tripCategoryId ?? "",
    options: [NO_CATEGORY, ...chosen.categories.map(toOption)],
    disabled: false,
    hint: null,
  };
}

/**
 * Trip and Trip Category in Edit Row. Both stay in place on every type and while the
 * trips are read, so nothing under them moves. `form.trip` is what the owner chose,
 * and left out, the row's own shows.
 */
export function rowTripView(read: RowTripsRead, form: Pick<RowForm, "trip" | "type">): RowTripView {
  if (read === "loading") {
    return {
      trip: closed({ value: "", text: "Loading trips..." }, null),
      category: closed(NO_CATEGORY, null),
    };
  }
  if (read === "failed") {
    return {
      trip: closed({ value: "", text: "-" }, UNREAD),
      category: closed({ value: "", text: "-" }, null),
    };
  }
  if (read.choices.length === 0) {
    return { trip: closed(NO_TRIP, "Create a trip on Trips first."), category: closed(NO_CATEGORY, null) };
  }

  const trip = form.trip === undefined ? read.trip : form.trip;
  const chosen = read.choices.find(({ id }) => id === trip?.tripId);
  return {
    trip: {
      value: chosen?.id ?? "",
      options: [NO_TRIP, ...read.choices.map(toOption)],
      disabled: false,
      hint: tripHint(read, chosen, form.type),
    },
    category: categoryField(trip, chosen),
  };
}

/** Another trip has other categories, so choosing one clears the category. */
export function chosenTrip(tripId: string): RowTrip | null {
  return tripId === "" ? null : { tripId, tripCategoryId: null };
}

/** One of the categories of the trip that's chosen already. */
export function chosenTripCategory(tripId: string, categoryId: string): RowTrip {
  return { tripId, tripCategoryId: categoryId === "" ? null : categoryId };
}
