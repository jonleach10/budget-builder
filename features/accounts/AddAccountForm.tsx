"use client";

import { useId, useState, type FormEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { DialogFields } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { glassField, NativeSelect } from "@/components/ui/native-select";
import { FieldError } from "@/components/ui/notice";
import { useSave } from "@/hooks/use-save";
import { clearSent } from "@/lib/clearSent";
import { cn } from "@/lib/utils";
import { addAccountAction } from "./accountActions";
import { NAME_LIMIT, type NewAccountInput } from "./accountChanges";
import type { KindOption } from "./accountKinds";

export type AddedAccount = { accountId: string; notice: string };

type AddAccountFormProps = {
  /** The kinds the owner's countries allow, from kindOptions. */
  kinds: readonly KindOption[];
  onAdded?: (added: AddedAccount) => void;
  /** As Add Account sends the form, so a list can show it before the reply. */
  onAdding?: (input: NewAccountInput) => void;
  /** Beside Add Account, such as Cancel in a dialog. */
  secondary?: ReactNode;
  className?: string;
};

/**
 * Account Type, Name and Last Four Digits. The type sets the statement format,
 * currency and country, so the owner never types them. After an account is
 * added, the form empties and keeps the type, ready for the next account.
 */
export function AddAccountForm({
  kinds,
  onAdded,
  onAdding,
  secondary,
  className,
}: AddAccountFormProps) {
  const [kind, setKind] = useState<string>(kinds[0]?.value ?? "");
  const [name, setName] = useState("");
  const [lastFour, setLastFour] = useState("");
  const [error, setError] = useState<string | null>(null);
  const { saving, run } = useSave();
  const id = useId();
  const hint = kinds.find((option) => option.value === kind)?.hint ?? "";

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    const input: NewAccountInput = { kind, name, lastFour };

    run(
      () => addAccountAction(input),
      (result) => {
        if (!result.ok) {
          setError(result.message);
          return;
        }
        setName(clearSent(name));
        setLastFour(clearSent(lastFour));
        onAdded?.({ accountId: result.accountId, notice: result.notice });
      },
      onAdding && (() => onAdding(input)),
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      aria-label="Add Account"
      className={cn("text-left", className)}>
      <DialogFields saving={saving}>
        <div className="space-y-1.5">
          <Label htmlFor={`${id}-kind`} className="text-caption text-moon-mist">
            Account Type
          </Label>
          <NativeSelect
            id={`${id}-kind`}
            value={kind}
            onChange={(event) => setKind(event.target.value)}>
            {kinds.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </NativeSelect>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor={`${id}-name`} className="text-caption text-moon-mist">
            Name
          </Label>
          <Input
            id={`${id}-name`}
            className={glassField}
            placeholder="Joint Checking"
            autoComplete="off"
            maxLength={NAME_LIMIT}
            value={name}
            aria-invalid={error !== null}
            aria-describedby={`${id}-error`}
            onChange={(event) => setName(event.target.value)}
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor={`${id}-last-four`} className="text-caption text-moon-mist">
            Last Four Digits
          </Label>
          <Input
            id={`${id}-last-four`}
            className={cn(glassField, "w-28 tabular-nums")}
            placeholder="1234"
            inputMode="numeric"
            autoComplete="off"
            maxLength={4}
            value={lastFour}
            aria-invalid={error !== null}
            aria-describedby={`${id}-hint ${id}-error`}
            onChange={(event) => setLastFour(event.target.value)}
          />
          <p id={`${id}-hint`} className="text-caption text-muted-foreground">
            {hint}
          </p>
        </div>

        <FieldError id={`${id}-error`} message={error} />

        <div className="flex flex-col-reverse gap-2 md:flex-row md:justify-end">
          {secondary}
          <Button type="submit" className="h-11 md:h-9" disabled={saving}>
            {saving ? "Adding..." : "Add Account"}
          </Button>
        </div>
      </DialogFields>
    </form>
  );
}
