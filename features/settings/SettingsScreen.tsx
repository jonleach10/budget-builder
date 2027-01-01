"use client";

import {
  useId,
  useOptimistic,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { PageFrame } from "@/components/page-frame";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { glassField } from "@/components/ui/native-select";
import { FieldError, Notice, useNotice, type NoticeMessage } from "@/components/ui/notice";
import { DataSection } from "@/features/data/DataSection";
import type { BalanceActions } from "@/features/savings/BalanceDialogs";
import { SavingsSection } from "@/features/savings/SavingsSection";
import type { SavingsSectionData } from "@/features/savings/savingsLines";
import { useServerAction } from "@/hooks/use-server-action";
import type { ActionResult } from "@/lib/actionResult";
import { clearSent } from "@/lib/clearSent";
import type { Direction } from "@/lib/ordering";
import type { CategoryRow } from "./categories";
import type { Countries } from "./countries";
import { CountriesCard } from "./CountriesCard";
import { baseCurrencyText, settingsSubtitle } from "./countriesText";
import { NamedCards, NamedTable, useNamedList } from "./NamedList";
import {
  withCategoryChange,
  type CategoryChange,
  type ShownCategory,
} from "./optimisticCategories";

/** Fixed, because stored USD amounts are locked at import. */
const BASE_CURRENCY = "USD";

/** What the screen asks for. Its page says who answers. */
export type SettingsActions = {
  addCategory: (name: string) => Promise<ActionResult>;
  moveCategory: (id: string, direction: Direction) => Promise<ActionResult>;
  renameCategory: (id: string, name: string) => Promise<ActionResult>;
  deleteCategory: (id: string) => Promise<ActionResult>;
  chooseCountries: (choice: Countries) => Promise<ActionResult>;
  balances: BalanceActions;
};

/** One object, so a re-render behind a dialog doesn't make it a new failure. */
const NOT_LOADED: NoticeMessage = {
  tone: "error",
  text: "The categories can't be loaded. Reload the page to try again.",
};

function AddCategoryForm({
  className,
  addCategory,
  onAdding,
}: {
  className: string;
  addCategory: SettingsActions["addCategory"];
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
      () => addCategory(name),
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
  savings,
  actions,
  show,
}: {
  countries: Countries | null;
  savings: SavingsSectionData | null;
  actions: SettingsActions;
  show: (message: NoticeMessage | null) => void;
}) {
  return (
    <>
      {countries !== null && (
        <CountriesCard
          countries={countries}
          chooseCountries={actions.chooseCountries}
          onSwitched={(text) => show({ tone: "done", text })}
        />
      )}
      <BaseCurrencyCard countries={countries} />
      <SavingsSection savings={savings} actions={actions.balances} />
      <DataSection show={show} />
    </>
  );
}

export function SettingsScreen({
  categories,
  savings,
  countries,
  actions,
}: {
  categories: readonly CategoryRow[] | null;
  savings: SavingsSectionData | null;
  /** Null only before setup, which the layout sends the owner to first. */
  countries: Countries | null;
  actions: SettingsActions;
}) {
  const { message: notice, show: setNotice, region } = useNotice();
  // A change shows at once and lasts until the server's list arrives. If the
  // server refuses it, React drops it and the stored list shows again.
  const [shown, change] = useOptimistic<readonly ShownCategory[], CategoryChange>(
    categories ?? [],
    withCategoryChange,
  );

  const list = useNamedList(
    {
      move: actions.moveCategory,
      rename: actions.renameCategory,
      remove: actions.deleteCategory,
    },
    { change, show: setNotice },
  );
  const subtitle = settingsSubtitle(countries);

  if (categories === null) {
    return (
      <PageFrame title="Settings" subtitle={subtitle}>
        <Notice message={notice ?? NOT_LOADED} region={region} />
        <OwnerCards countries={countries} savings={savings} actions={actions} show={setNotice} />
      </PageFrame>
    );
  }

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
          <NamedTable caption="Categories" categories={shown} actions={list} />
        </ListOrEmpty>
        <AddCategoryForm
          className="flex flex-wrap items-end gap-x-3 gap-y-1.5 border-t border-border px-6 py-5"
          addCategory={actions.addCategory}
          onAdding={add}
        />
      </section>

      <section
        aria-label="Categories"
        className="flex flex-col gap-3 md:hidden">
        <h2 className="text-body font-medium text-ice-highlight">Categories</h2>
        <AddCategoryForm
          className="flex flex-col gap-3"
          addCategory={actions.addCategory}
          onAdding={add}
        />
        <ListOrEmpty categories={shown}>
          <NamedCards categories={shown} actions={list} />
        </ListOrEmpty>
      </section>

      <OwnerCards countries={countries} savings={savings} actions={actions} show={setNotice} />
    </PageFrame>
  );
}
