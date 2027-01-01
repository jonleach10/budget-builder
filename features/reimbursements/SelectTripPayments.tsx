import { useId, useState } from "react";
import { OutlineButton } from "@/components/ui/action-buttons";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { tripStepText, type TripPayments } from "./choosePayments";

/**
 * One step for money back for a whole trip, such as a friend's half. It selects the
 * payments and saves nothing. It sits in Choose Payment's form, so it has none itself.
 */
export function SelectTripPayments({
  trips,
  onSelect,
}: {
  /** Only the ones with a payment to select. With none, there's no button. */
  trips: readonly TripPayments[];
  onSelect: (trip: TripPayments) => void;
}) {
  const [open, setOpen] = useState(false);
  const [chosenId, setChosenId] = useState<string | null>(null);
  const fieldId = useId();
  if (trips.length === 0) return null;
  // The payments can be read again meanwhile, and the chosen trip can have none left.
  const chosen = trips.find(({ id }) => id === chosenId) ?? trips[0];

  return (
    <>
      <OutlineButton className="self-start md:h-8 md:px-3" onClick={() => setOpen(true)}>
        Select a Trip&apos;s Payments...
      </OutlineButton>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent aria-describedby={undefined}>
          <DialogTitle>Select a Trip&apos;s Payments</DialogTitle>
          <div className="space-y-1.5">
            <Label htmlFor={fieldId} className="text-caption text-moon-mist">
              Trip
            </Label>
            <NativeSelect
              id={fieldId}
              aria-describedby={`${fieldId}-hint`}
              value={chosen.id}
              onChange={(event) => setChosenId(event.target.value)}>
              {trips.map(({ id, name }) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </NativeSelect>
            <p id={`${fieldId}-hint`} className="text-caption text-muted-foreground">
              {tripStepText(chosen)}
            </p>
          </div>
          <DialogFooter className="max-md:flex-col-reverse">
            <OutlineButton onClick={() => setOpen(false)}>Cancel</OutlineButton>
            <Button
              type="button"
              className="h-11 md:h-9"
              onClick={() => {
                onSelect(chosen);
                setOpen(false);
              }}>
              Select Payments
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
