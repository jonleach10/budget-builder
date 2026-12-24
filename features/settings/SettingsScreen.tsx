"use client";

import {
  useId,
  useOptimistic,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { ArrowDown, ArrowUp, Pencil, Trash2 } from "lucide-react";
import { PageFrame } from "@/components/page-frame";
import { IconButton, OutlineButton } from "@/components/ui/action-buttons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { glassField } from "@/components/ui/native-select";
import { FieldError, Notice, useNotice, type NoticeMessage } from "@/components/ui/notice";
import { DataSection } from "@/features/data/DataSection";
import { useSave } from "@/hooks/use-save";
import { useServerAction } from "@/hooks/use-server-action";
import { clearSent } from "@/lib/clearSent";
import type { Direction } from "@/lib/ordering";
import { cn } from "@/lib/utils";
import {
  addCategoryAction,
  deleteCategoryAction,
  moveCategoryAction,
  renameCategoryAction,
} from "./actions";
import type { CategoryRow } from "./categories";
import type { Countries } from "./countries";
import { CountriesCard } from "./CountriesCard";
import { baseCurrencyText, settingsSubtitle } from "./countriesText";
import {
  withCategoryChange,
  type CategoryChange,
  type ShownCategory,
} from "./optimisticCategories";

/** Fixed, because stored USD amounts are locked at import. */
const BASE_CURRENCY = "USD";

/** One object, so a re-render behind a dialog doesn't make it a new failure. */
const NOT_LOADED: NoticeMessage = {
  tone: "error",
  text: "The categories can't be loaded. Reload the page to try again.",
};

type Renaming = { id: string; text: string; error: string | null };

type CategoryActions = {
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
  actions: CategoryActions;
};

function AddCategoryForm({
  className,
  onAdding,
}: {
  className: string;
  /** Shows the new category in the list while it's being added. */
  onAdding: (name: string) => void;
}) {
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const { pending, run } = useServerAction();
  const id = useId();

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    run(
      () => addCategoryAction(name),
      (result) => {
        if (result.ok) setName(clearSent(name));
        else setError(result.message);
      },
      () => onAdding(name),
    );
  }

  return (
    <form onSubmit={handleSubmit} className={className}>
      <div className="flex-1 space-y-1.5 md:max-w-[320px]">
        <Label htmlFor={id} className="text-caption text-moon-mist">
          New Category
        </Label>
        <Input
          id={id}
          className={glassField}
          placeholder="Pets"
          autoComplete="off"
          value={name}
          aria-invalid={error !== null}
          aria-describedby={`${id}-error`}
          onChange={(event) => setName(event.target.value)}
        />
      </div>
      <Button type="submit" className="h-11 md:h-9" disabled={pending}>
        {pending ? "Adding..." : "Add Category"}
      </Button>
      <div className="basis-full">
        <FieldError id={`${id}-error`} message={error} />
      </div>
    </form>
  );
}

function RenameField({
  category,
  formId,
  actions,
}: {
  category: CategoryRow;
  formId: string;
  actions: CategoryActions;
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
  actions: CategoryActions;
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
  actions: CategoryActions;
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
  actions: CategoryActions;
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
  actions: CategoryActions;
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

function CategoryTable({ categories, actions }: ListProps) {
  const formId = "rename-category";

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[520px] text-body-sm">
        <caption className="sr-only">Categories</caption>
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
                <td className="py-1.5 pr-2 pl-6">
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

function CategoryCards({ categories, actions }: ListProps) {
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

function ListOrEmpty({
  categories,
  children,
}: {
  categories: readonly CategoryRow[];
  children: ReactNode;
}) {
  return categories.length > 0 ? (
    children
  ) : (
    <p className="px-6 pb-5 text-body-sm text-muted-foreground max-md:px-0 max-md:pb-0">
      No categories yet.
    </p>
  );
}

function BaseCurrencyCard({ countries }: { countries: Countries | null }) {
  return (
    <Card className="flex items-center justify-between gap-3 p-4 max-md:order-first md:p-6">
      <div className="space-y-0.5">
        <h2 className="text-body font-medium text-ice-highlight">
          Base Currency
        </h2>
        <p className="text-caption text-muted-foreground">
          {baseCurrencyText(countries)}
        </p>
      </div>
      <Badge>{BASE_CURRENCY}</Badge>
    </Card>
  );
}

/** The cards after the categories, shown even when the categories can't be read. */
function OwnerCards({
  countries,
  show,
}: {
  countries: Countries | null;
  show: (message: NoticeMessage | null) => void;
}) {
  return (
    <>
      {countries !== null && (
        <CountriesCard
          countries={countries}
          onSwitched={(text) => show({ tone: "done", text })}
        />
      )}
      <BaseCurrencyCard countries={countries} />
      <DataSection show={show} />
    </>
  );
}

export function SettingsScreen({
  categories,
  countries,
}: {
  categories: readonly CategoryRow[] | null;
  /** Null only before setup, which the layout sends the owner to first. */
  countries: Countries | null;
}) {
  const { message: notice, show: setNotice, region } = useNotice();
  const [renaming, setRenaming] = useState<Renaming | null>(null);
  const { pending, run } = useServerAction();
  const rename = useSave();
  // A change shows at once and lasts until the server's list arrives. If the
  // server refuses it, React drops it and the stored list shows again.
  const [shown, change] = useOptimistic<readonly ShownCategory[], CategoryChange>(
    categories ?? [],
    withCategoryChange,
  );
  const subtitle = settingsSubtitle(countries);

  if (categories === null) {
    return (
      <PageFrame title="Settings" subtitle={subtitle}>
        <Notice message={notice ?? NOT_LOADED} region={region} />
        <OwnerCards countries={countries} show={setNotice} />
      </PageFrame>
    );
  }

  const actions: CategoryActions = {
    busy: pending || rename.saving,
    renaming,
    savingRename: rename.saving,
    move(id, direction) {
      setNotice(null);
      run(
        () => moveCategoryAction(id, direction),
        (result) => {
          if (!result.ok) setNotice({ tone: "error", text: result.message });
        },
        () => change({ kind: "move", id, direction }),
      );
    },
    remove(id) {
      setNotice(null);
      // The row goes at once. The notice waits for the server, which may refuse
      // a category that's in use, and then the row comes back beside its reason.
      run(
        () => deleteCategoryAction(id),
        (result) => {
          setNotice(
            result.ok
              ? { tone: "done", text: result.notice ?? "" }
              : { tone: "error", text: result.message },
          );
        },
        () => change({ kind: "delete", id }),
      );
    },
    startRename({ id, name }) {
      setNotice(null);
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
        () => renameCategoryAction(id, text),
        (result) =>
          setRenaming(result.ok ? null : { id, text, error: result.message }),
        () => change({ kind: "rename", id, name: text }),
      );
    },
  };
  const add = (name: string) => change({ kind: "add", name });

  return (
    <PageFrame title="Settings" subtitle={subtitle}>
      <Notice message={notice} region={region} />

      <section
        aria-label="Categories"
        className="hidden overflow-hidden rounded-2xl bg-card shadow-glass md:block">
        <h2 className="px-6 py-5 text-body font-medium text-ice-highlight">
          Categories
        </h2>
        <ListOrEmpty categories={shown}>
          <CategoryTable categories={shown} actions={actions} />
        </ListOrEmpty>
        <AddCategoryForm
          className="flex flex-wrap items-end gap-x-3 gap-y-1.5 border-t border-border px-6 py-5"
          onAdding={add}
        />
      </section>

      <section
        aria-label="Categories"
        className="flex flex-col gap-3 md:hidden">
        <h2 className="text-body font-medium text-ice-highlight">Categories</h2>
        <AddCategoryForm className="flex flex-col gap-3" onAdding={add} />
        <ListOrEmpty categories={shown}>
          <CategoryCards categories={shown} actions={actions} />
        </ListOrEmpty>
      </section>

      <OwnerCards countries={countries} show={setNotice} />
    </PageFrame>
  );
}
