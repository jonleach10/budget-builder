import { useState, type FormEvent } from "react";
import { ArrowDown, ArrowUp, Pencil, Trash2 } from "lucide-react";
import { IconButton, OutlineButton } from "@/components/ui/action-buttons";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { glassField } from "@/components/ui/native-select";
import { FieldError, type NoticeMessage } from "@/components/ui/notice";
import { useSave } from "@/hooks/use-save";
import { useServerAction } from "@/hooks/use-server-action";
import type { ActionResult } from "@/lib/actionResult";
import type { Direction } from "@/lib/ordering";
import { cn } from "@/lib/utils";
import type { CategoryRow } from "./categories";
import type { CategoryChange, ShownCategory } from "./optimisticCategories";

/**
 * A list of names the owner orders, renames and deletes: Settings' categories, and
 * a trip's own.
 */

type Renaming = { id: string; text: string; error: string | null };

type NamedListActions = {
  busy: boolean;
  renaming: Renaming | null;
  /** While a rename saves, its field can't change or close, and no other opens. */
  savingRename: boolean;
  move: (id: string, direction: Direction) => void;
  remove: (id: string) => void;
  startRename: (category: CategoryRow) => void;
  changeRename: (text: string) => void;
  cancelRename: () => void;
  saveRename: () => void;
};

type ListProps = {
  categories: readonly ShownCategory[];
  actions: NamedListActions;
};

/** The requests behind the buttons. */
type Sends = {
  move: (id: string, direction: Direction) => Promise<ActionResult>;
  rename: (id: string, name: string) => Promise<ActionResult>;
  remove: (id: string) => Promise<ActionResult>;
};

/** What the list's buttons do, and the rename that's open. */
export function useNamedList(
  sends: Sends,
  {
    change,
    show,
  }: {
    /** Shows a change in the list as it's sent. If the server refuses it, it's undone. */
    change: (change: CategoryChange) => void;
    show: (message: NoticeMessage | null) => void;
  },
): NamedListActions {
  const [renaming, setRenaming] = useState<Renaming | null>(null);
  const { pending, run } = useServerAction();
  const rename = useSave();

  return {
    busy: pending || rename.saving,
    renaming,
    savingRename: rename.saving,
    move(id, direction) {
      show(null);
      run(
        () => sends.move(id, direction),
        (result) => {
          if (!result.ok) show({ tone: "error", text: result.message });
        },
        () => change({ kind: "move", id, direction }),
      );
    },
    remove(id) {
      show(null);
      // The row goes at once. The notice waits for the server, which may refuse,
      // and then the row comes back beside its reason.
      run(
        () => sends.remove(id),
        (result) => {
          show(
            result.ok
              ? { tone: "done", text: result.notice ?? "" }
              : { tone: "error", text: result.message },
          );
        },
        () => change({ kind: "delete", id }),
      );
    },
    startRename({ id, name }) {
      show(null);
      setRenaming({ id, text: name, error: null });
    },
    changeRename(text) {
      setRenaming((current) => current && { ...current, text });
    },
    cancelRename() {
      setRenaming(null);
    },
    saveRename() {
      if (renaming === null) return;
      const { id, text } = renaming;
      setRenaming({ id, text, error: null });

      // The field stays open, saving, until the server answers, so closing it
      // still means the name is stored, and the reply finds the field that sent
      // it. The new name is already in the list behind it, so the old one
      // doesn't show while the screen catches up.
      rename.run(
        () => sends.rename(id, text),
        (result) =>
          setRenaming(result.ok ? null : { id, text, error: result.message }),
        () => change({ kind: "rename", id, name: text }),
      );
    },
  };
}

function RenameField({
  category,
  formId,
  actions,
}: {
  category: CategoryRow;
  formId: string;
  actions: NamedListActions;
}) {
  const { renaming, savingRename, changeRename, cancelRename, saveRename } = actions;
  if (renaming === null) return null;

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    saveRename();
  }

  return (
    <form id={formId} onSubmit={handleSubmit} className="space-y-1.5">
      <Input
        autoFocus
        // Read-only, not disabled, so it keeps the keyboard if the save fails.
        readOnly={savingRename}
        className={cn(glassField, "read-only:cursor-not-allowed read-only:opacity-50")}
        aria-label={`New name for ${category.name}`}
        autoComplete="off"
        value={renaming.text}
        aria-invalid={renaming.error !== null}
        aria-describedby={`${formId}-error`}
        onChange={(event) => changeRename(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Escape" && !savingRename) cancelRename();
        }}
      />
      <FieldError id={`${formId}-error`} message={renaming.error} />
    </form>
  );
}

function RenameButtons({
  formId,
  actions,
}: {
  formId: string;
  actions: NamedListActions;
}) {
  return (
    <>
      <OutlineButton disabled={actions.savingRename} onClick={actions.cancelRename}>
        Cancel
      </OutlineButton>
      <Button
        type="submit"
        form={formId}
        variant="ghost"
        className="h-11 bg-frost-wash text-white shadow-hairline md:h-9"
        disabled={actions.busy}>
        {actions.busy ? "Saving..." : "Save"}
      </Button>
    </>
  );
}

function MoveButtons({
  category,
  isFirst,
  isLast,
  actions,
}: {
  category: ShownCategory;
  isFirst: boolean;
  isLast: boolean;
  actions: NamedListActions;
}) {
  const busy = actions.busy || category.pending === true;
  return (
    <>
      <IconButton
        label={`Move ${category.name} up`}
        icon={ArrowUp}
        disabled={isFirst || busy}
        onClick={() => actions.move(category.id, "up")}
      />
      <IconButton
        label={`Move ${category.name} down`}
        icon={ArrowDown}
        disabled={isLast || busy}
        onClick={() => actions.move(category.id, "down")}
      />
    </>
  );
}

/** A category still being added has no stored ID, so it can't be renamed yet. */
function RenameButton({
  category,
  actions,
  phone,
}: {
  category: ShownCategory;
  actions: NamedListActions;
  phone: boolean;
}) {
  const disabled = actions.savingRename || category.pending === true;
  return phone ? (
    <IconButton
      label={`Rename ${category.name}`}
      icon={Pencil}
      disabled={disabled}
      onClick={() => actions.startRename(category)}
    />
  ) : (
    <OutlineButton disabled={disabled} onClick={() => actions.startRename(category)}>
      Rename
    </OutlineButton>
  );
}

function DeleteButton({
  category,
  actions,
}: {
  category: ShownCategory;
  actions: NamedListActions;
}) {
  return (
    <IconButton
      label={`Delete ${category.name}`}
      icon={Trash2}
      disabled={actions.busy || category.pending === true}
      onClick={() => actions.remove(category.id)}
    />
  );
}

export function NamedTable({
  caption,
  categories,
  actions,
}: ListProps & { caption: string }) {
  const formId = "rename-category";

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[520px] text-body-sm">
        <caption className="sr-only">{caption}</caption>
        <thead className="bg-background text-left text-caption text-muted-foreground">
          <tr className="border-b border-border">
            <th scope="col" className="py-2.5 pr-2 pl-6 font-medium">
              Name
            </th>
            <th
              scope="col"
              className="w-[248px] py-2.5 pr-6 pl-2 text-right font-medium">
              Actions
            </th>
          </tr>
        </thead>
        <tbody>
          {categories.map((category, index) => {
            const isRenaming = actions.renaming?.id === category.id;

            return (
              <tr
                key={category.id}
                className="border-b border-border last:border-b-0">
                <td className="py-1.5 pr-2 pl-6 [overflow-wrap:anywhere]">
                  {isRenaming ? (
                    <RenameField
                      category={category}
                      formId={formId}
                      actions={actions}
                    />
                  ) : (
                    category.name
                  )}
                </td>
                <td className="py-1.5 pr-6 pl-2 align-top">
                  <div className="flex items-center justify-end gap-0.5">
                    {isRenaming ? (
                      <RenameButtons formId={formId} actions={actions} />
                    ) : (
                      <>
                        <MoveButtons
                          category={category}
                          isFirst={index === 0}
                          isLast={index === categories.length - 1}
                          actions={actions}
                        />
                        <RenameButton
                          category={category}
                          actions={actions}
                          phone={false}
                        />
                        <DeleteButton category={category} actions={actions} />
                      </>
                    )}
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function NamedCards({ categories, actions }: ListProps) {
  const formId = "rename-category-phone";

  return (
    <Card className="overflow-hidden">
      <ul className="divide-y divide-border text-body-sm">
        {categories.map((category, index) => (
          <li key={category.id}>
            {actions.renaming?.id === category.id ? (
              <div className="flex flex-col gap-2 px-4 py-3">
                <RenameField
                  category={category}
                  formId={formId}
                  actions={actions}
                />
                <div className="flex justify-end gap-2">
                  <RenameButtons formId={formId} actions={actions} />
                </div>
              </div>
            ) : (
              <div className="flex min-h-14 items-center justify-between gap-3 py-1 pr-2 pl-4">
                <span className="min-w-0 [overflow-wrap:anywhere]">
                  {category.name}
                </span>
                <div className="flex shrink-0">
                  <MoveButtons
                    category={category}
                    isFirst={index === 0}
                    isLast={index === categories.length - 1}
                    actions={actions}
                  />
                  <RenameButton category={category} actions={actions} phone />
                  <DeleteButton category={category} actions={actions} />
                </div>
              </div>
            )}
          </li>
        ))}
      </ul>
    </Card>
  );
}
