import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import type { RowTrip } from "@/features/trips/rowTrip";
import { chosenTrip, chosenTripCategory, type RowTripView } from "./rowTripView";

function TripMenu({
  id,
  label,
  field: { value, options, disabled, hint },
  onChange,
}: {
  id: string;
  label: string;
  field: RowTripView["trip"];
  onChange: (value: string) => void;
}) {
  const hintId = `${id}-hint`;
  return (
    <div className="min-w-0 space-y-1.5">
      <Label htmlFor={id} className="text-caption text-moon-mist">
        {label}
      </Label>
      <NativeSelect
        id={id}
        value={value}
        disabled={disabled}
        aria-describedby={hint === null ? undefined : hintId}
        onChange={(event) => onChange(event.target.value)}>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.text}
          </option>
        ))}
      </NativeSelect>
      {hint !== null && (
        <p id={hintId} className="text-caption text-muted-foreground [overflow-wrap:anywhere]">
          {hint}
        </p>
      )}
    </div>
  );
}

/** Which trip the row is in, and which of that trip's categories. */
export function RowTripFields({
  view,
  fieldId,
  onChange,
}: {
  view: RowTripView;
  fieldId: string;
  onChange: (trip: RowTrip | null) => void;
}) {
  return (
    <div className="grid gap-3 md:grid-cols-2">
      <TripMenu
        id={`${fieldId}-trip`}
        label="Trip"
        field={view.trip}
        onChange={(tripId) => onChange(chosenTrip(tripId))}
      />
      <TripMenu
        id={`${fieldId}-trip-category`}
        label="Trip Category"
        field={view.category}
        onChange={(categoryId) => onChange(chosenTripCategory(view.trip.value, categoryId))}
      />
    </div>
  );
}
