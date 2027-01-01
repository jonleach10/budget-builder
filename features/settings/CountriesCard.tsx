"use client";

import { useState } from "react";
import { OutlineButton } from "@/components/ui/action-buttons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFields,
  DialogFooter,
  DialogTitle,
} from "@/components/ui/dialog";
import { FieldError } from "@/components/ui/notice";
import { useSave } from "@/hooks/use-save";
import type { ActionResult } from "@/lib/actionResult";
import type { Countries } from "./countries";
import { countriesSwitch } from "./countriesText";

/**
 * Shows the owner's countries and switches to the other choice, after a confirm
 * step that says what shows or hides and that nothing is deleted.
 */
export function CountriesCard({
  countries,
  chooseCountries,
  onSwitched,
}: {
  countries: Countries;
  chooseCountries: (choice: Countries) => Promise<ActionResult>;
  onSwitched: (text: string) => void;
}) {
  const offer = countriesSwitch(countries);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { saving, run } = useSave();

  function close() {
    setError(null);
    setOpen(false);
  }

  function handleSwitch() {
    setError(null);
    run(
      () => chooseCountries(offer.target),
      (result) => {
        if (!result.ok) {
          setError(result.message);
          return;
        }
        close();
        onSwitched(offer.done);
      },
    );
  }

  return (
    <Card className="flex flex-col gap-3 p-4 md:flex-row md:items-center md:justify-between md:p-6">
      <div className="space-y-0.5">
        <div className="flex items-center gap-2">
          <h2 className="text-body font-medium text-ice-highlight">Countries</h2>
          <Badge>{offer.current.label}</Badge>
        </div>
        <p className="text-caption text-muted-foreground">
          {offer.current.hint}
        </p>
      </div>
      <OutlineButton className="shrink-0" onClick={() => setOpen(true)}>
        {offer.button}
      </OutlineButton>

      <Dialog
        open={open}
        onOpenChange={(next) => {
          if (!next) close();
        }}>
        <DialogContent>
          <DialogTitle>{offer.title}</DialogTitle>
          <DialogDescription>{offer.text}</DialogDescription>
          <DialogFields saving={saving}>
            <FieldError message={error} />
            {/* On a phone the buttons stack and fill the width, confirm on top. */}
            <DialogFooter className="max-md:flex-col-reverse">
              <OutlineButton onClick={close}>Cancel</OutlineButton>
              <Button className="h-11 md:h-9" onClick={handleSwitch}>
                {saving ? "Saving..." : offer.confirm}
              </Button>
            </DialogFooter>
          </DialogFields>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
