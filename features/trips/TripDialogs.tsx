import { useId, useState, type FormEvent } from "react";
import { DangerButton, OutlineButton } from "@/components/ui/action-buttons";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFields,
  DialogFooter,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { glassField } from "@/components/ui/native-select";
import { FieldError } from "@/components/ui/notice";
import { useSave } from "@/hooks/use-save";
import type { ActionResult } from "@/lib/actionResult";

/** On a phone the buttons fill the dialog, the main one first. */
const FOOTER = "max-md:flex-col-reverse";

type NameResult = { ok: true; tripId?: string } | { ok: false; message: string };

/** Names a trip, new or not. Mount it only while it's open, so it starts from `name`. */
export function TripNameDialog({
  title,
  name: start,
  hint,
  submitText,
  onClose,
  send,
  onSaved,
}: {
  title: string;
  name: string;
  hint?: string;
  submitText: string;
  onClose: () => void;
  send: (name: string) => Promise<NameResult>;
  /** Called with the trip's ID when it's a new one. */
  onSaved: (tripId?: string) => void;
}) {
  const [name, setName] = useState(start);
  const [error, setError] = useState<string | null>(null);
  const { saving, run } = useSave();
  const id = useId();

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    run(
      () => send(name),
      (result) => {
        if (result.ok) onSaved(result.tripId);
        else setError(result.message);
      },
    );
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}>
      <DialogContent aria-describedby={undefined}>
        <DialogTitle>{title}</DialogTitle>
        <form onSubmit={handleSubmit}>
          <DialogFields saving={saving}>
            <div className="space-y-1.5">
              <Label htmlFor={`${id}-name`} className="text-caption text-moon-mist">
                Name
              </Label>
              <Input
                id={`${id}-name`}
                className={glassField}
                placeholder="Lake Weekend"
                autoComplete="off"
                value={name}
                aria-invalid={error !== null}
                aria-describedby={`${id}-error`}
                onChange={(event) => setName(event.target.value)}
              />
              <FieldError id={`${id}-error`} message={error} />
            </div>
            {hint !== undefined && (
              <p className="text-caption text-muted-foreground">{hint}</p>
            )}
            <DialogFooter className={FOOTER}>
              <OutlineButton onClick={onClose}>Cancel</OutlineButton>
              <Button type="submit" className="h-11 md:h-9">
                {saving ? "Saving..." : submitText}
              </Button>
            </DialogFooter>
          </DialogFields>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Says what a delete takes with it, before it does. Mount it only while it's open. */
export function DeleteDialog({
  title,
  text,
  onClose,
  send,
  onDeleted,
}: {
  /** The heading, and the button that deletes. */
  title: string;
  text: string;
  onClose: () => void;
  send: () => Promise<ActionResult>;
  /** Called with what the page can say. */
  onDeleted: (notice: string) => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const { saving, run } = useSave();

  function handleDelete() {
    setError(null);
    run(send, (result) => {
      if (result.ok) onDeleted(result.notice ?? "");
      else setError(result.message);
    });
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}>
      <DialogContent role="alertdialog">
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>{text}</DialogDescription>
        <DialogFields saving={saving}>
          <FieldError message={error} />
          <DialogFooter className={FOOTER}>
            <OutlineButton onClick={onClose}>Cancel</OutlineButton>
            <DangerButton onClick={handleDelete}>
              {saving ? "Deleting..." : title}
            </DangerButton>
          </DialogFooter>
        </DialogFields>
      </DialogContent>
    </Dialog>
  );
}
