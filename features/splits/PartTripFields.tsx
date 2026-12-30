import { NativeSelect } from "@/components/ui/native-select";
import type { RowTrip, TripChoice } from "@/features/trips/rowTrip";

/**
 * The trip one part is in, and one of that trip's categories. Another trip has other
 * categories, so choosing one clears the category. With no trips there's nothing to
 * choose, and no field.
 */
export function PartTripFields({
  title,
  trip,
  choices,
  onChange,
}: {
  /** Names the part, because every part has the same two. */
  title: string;
  trip: RowTrip | null;
  choices: readonly TripChoice[];
  onChange: (trip: RowTrip | null) => void;
}) {
  if (choices.length === 0) return null;
  const chosen = choices.find(({ id }) => id === trip?.tripId);
  return (
    <div className="col-span-full grid gap-2 md:grid-cols-2">
      <NativeSelect
        aria-label={`Trip of ${title}`}
        value={chosen?.id ?? ""}
        onChange={({ target: { value } }) =>
          onChange(value === "" ? null : { tripId: value, tripCategoryId: null })
        }>
        <option value="">No Trip</option>
        {choices.map(({ id, name }) => (
          <option key={id} value={id}>
            {name}
          </option>
        ))}
      </NativeSelect>
      {chosen !== undefined && chosen.categories.length > 0 && (
        <NativeSelect
          aria-label={`Trip category of ${title}`}
          value={trip?.tripCategoryId ?? ""}
          onChange={({ target: { value } }) =>
            onChange({ tripId: chosen.id, tripCategoryId: value === "" ? null : value })
          }>
          <option value="">No Trip Category</option>
          {chosen.categories.map(({ id, name }) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </NativeSelect>
      )}
    </div>
  );
}
