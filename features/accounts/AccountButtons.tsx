"use client";

import { useId, useOptimistic, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { OutlineButton } from "@/components/ui/action-buttons";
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
import { renameAccountAction } from "./accountActions";
import { NAME_LIMIT } from "./accountChanges";
import type { KindOption } from "./accountKinds";
import { accountHref } from "./accountParams";
import { AccountPicker } from "./AccountPicker";
import type { AccountPicker as PickerData } from "./accountScreenData";
import { AddAccountForm, type AddedAccount } from "./AddAccountForm";
import { withRenamedAccount, type AccountRename } from "./optimisticAccounts";
import { ACCOUNTS_PATH } from "./rememberedAccount";

const ADD_DESCRIPTION =
  "Import matches each statement to an account by its type and last four digits. Only the name can change later.";

/**
 * Opens the new account, so its page says what to import. An owner who left
 * Accounts before the reply stays where they went. The address is read, because
 * Back changes it at once, and the page only after the reply.
 */
function useOpenAdded() {
  const router = useRouter();
  return ({ accountId }: AddedAccount) => {
    if (window.location.pathname === ACCOUNTS_PATH) router.push(accountHref(accountId));
  };
}

function AddAccountDialog({
  kinds,
  open,
  onOpenChange,
}: {
  kinds: readonly KindOption[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const openAdded = useOpenAdded();

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogTitle>Add Account</DialogTitle>
        <DialogDescription>{ADD_DESCRIPTION}</DialogDescription>
        <AddAccountForm
          kinds={kinds}
          onAdded={(added) => {
            onOpenChange(false);
            openAdded(added);
          }}
          secondary={
            <OutlineButton onClick={() => onOpenChange(false)}>Cancel</OutlineButton>
          }
        />
      </DialogContent>
    </Dialog>
  );
}

function RenameAccountDialog({
  account,
  open,
  onOpenChange,
  onRenaming,
}: {
  account: { id: string; name: string };
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onRenaming?: (rename: AccountRename) => void;
}) {
  const [name, setName] = useState(account.name);
  const [error, setError] = useState<string | null>(null);
  const { saving, run } = useSave();
  const id = useId();

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    run(
      () => renameAccountAction(account.id, name),
      (result) => {
        if (result.ok) onOpenChange(false);
        else setError(result.message);
      },
      // The dialog stays open until the server answers; the picker behind it
      // shows the new name as it's sent, so nothing stale shows once it closes.
      onRenaming && (() => onRenaming({ id: account.id, name })),
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogTitle>Rename Account</DialogTitle>
        <DialogDescription>
          The type and last four digits stay the same, so imports still match
          this account.
        </DialogDescription>
        <form onSubmit={handleSubmit}>
          <DialogFields saving={saving}>
            <div className="space-y-1.5">
              <Label htmlFor={`${id}-name`} className="text-caption text-moon-mist">
                Name
              </Label>
              <Input
                id={`${id}-name`}
                className={glassField}
                autoComplete="off"
                maxLength={NAME_LIMIT}
                value={name}
                aria-invalid={error !== null}
                aria-describedby={`${id}-error`}
                onChange={(event) => setName(event.target.value)}
              />
            </div>
            <FieldError id={`${id}-error`} message={error} />
            <DialogFooter className="flex-col-reverse md:flex-row">
              <OutlineButton onClick={() => onOpenChange(false)}>Cancel</OutlineButton>
              <Button type="submit" className="h-11 md:h-9">
                {saving ? "Saving..." : "Save"}
              </Button>
            </DialogFooter>
          </DialogFields>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Rename Account and Add Account, beside the account picker. Rename starts from
 * the shown account's name each time it opens.
 */
export function AccountChangeButtons({
  kinds,
  current,
  onRenaming,
}: {
  kinds: readonly KindOption[];
  current: { id: string; name: string } | null;
  onRenaming?: (rename: AccountRename) => void;
}) {
  const [adding, setAdding] = useState(false);
  const [renaming, setRenaming] = useState(false);

  return (
    <div className="flex w-full gap-2 md:w-auto [&>*]:flex-1 md:[&>*]:flex-none">
      {current && (
        <OutlineButton onClick={() => setRenaming(true)}>Rename Account</OutlineButton>
      )}
      <OutlineButton onClick={() => setAdding(true)}>
        <Plus strokeWidth={1.5} aria-hidden="true" />
        Add Account
      </OutlineButton>
      {/* Mounted only while open, so each opening starts empty. */}
      {adding && (
        <AddAccountDialog kinds={kinds} open={adding} onOpenChange={setAdding} />
      )}
      {current && renaming && (
        <RenameAccountDialog
          key={current.id}
          account={current}
          open={renaming}
          onOpenChange={setRenaming}
          onRenaming={onRenaming}
        />
      )}
    </div>
  );
}

/**
 * The account picker, then Rename Account and Add Account. A rename shows in
 * the picker as it's sent, and goes back if the server refuses it.
 */
export function PickerAndButtons({
  picker: confirmed,
  kinds,
}: {
  picker: PickerData;
  kinds: readonly KindOption[];
}) {
  const [picker, showRename] = useOptimistic(confirmed, withRenamedAccount);
  const shown = picker.options.find(({ id }) => id === picker.selected);
  const current = shown ? { id: shown.id, name: shown.name } : null;

  return (
    <>
      <AccountPicker picker={picker} />
      <AccountChangeButtons kinds={kinds} current={current} onRenaming={showRename} />
    </>
  );
}

/** The whole form, inline, for an owner with no accounts yet. */
export function FirstAccountForm({ kinds }: { kinds: readonly KindOption[] }) {
  const openAdded = useOpenAdded();
  return (
    <AddAccountForm
      kinds={kinds}
      onAdded={openAdded}
      className="mt-3 w-full max-w-[360px]"
    />
  );
}
