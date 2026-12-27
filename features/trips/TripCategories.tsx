import { useId, useOptimistic, useState, type FormEvent } from "react";
import { OutlineButton } from "@/components/ui/action-buttons";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { glassField } from "@/components/ui/native-select";
import { FieldError, type NoticeMessage } from "@/components/ui/notice";
import { NamedCards, NamedTable, useNamedList } from "@/features/settings/NamedList";
import {
  withCategoryChange,
  type CategoryChange,
  type ShownCategory,
} from "@/features/settings/optimisticCategories";
import { useServerAction } from "@/hooks/use-server-action";
import { clearSent } from "@/lib/clearSent";
import { cn } from "@/lib/utils";
import {
  addTripCategoryAction,
  deleteTripCategoryAction,
  orderTripCategoriesAction,
  renameTripCategoryAction,
} from "./actions";
import type { NewTripCategory } from "./tripChanges";
import { DeleteDialog } from "./TripDialogs";
import type { TripPage } from "./tripPage";
import { deleteTripCategoryText } from "./tripTexts";

/** Without a field when nothing that was typed is wrong, such as a lost connection. */
type AddError = { message: string; field?: keyof NewTripCategory };

/** Only the field that's wrong has the edge, and has the message read with it. */
function markedField(isWrong: boolean, errorId: string, className?: string) {
  return {
    "aria-invalid": isWrong,
    "aria-describedby": isWrong ? errorId : undefined,
    className: cn(glassField, className, isWrong && "ring-1 ring-ember-glow/25 ring-inset"),
  };
}

function AddTripCategoryForm({
  tripId,
  onAdding,
}: {
  tripId: string;
  /** Shows the new one in the list while it's being added. */
  onAdding: (name: string) => void;
}) {
  const [name, setName] = useState("");
  const [planned, setPlanned] = useState("");
  const [error, setError] = useState<AddError | null>(null);
  const { pending, run } = useServerAction();
  const id = useId();
  const marked = (field: keyof NewTripCategory, className?: string) =>
    markedField(error?.field === field, `${id}-error`, className);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    run(
      () => addTripCategoryAction(tripId, { name, planned }),
      (result) => {
        if (!result.ok) {
          setError(result);
          return;
        }
        setName(clearSent(name));
        setPlanned(clearSent(planned));
      },
      () => onAdding(name),
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      aria-label="Add trip category"
      className="flex flex-col gap-3 border-t border-border px-4 py-4 md:px-6 md:py-5">
      <div className="grid gap-3 md:max-w-[520px] md:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor={`${id}-name`} className="text-caption text-moon-mist">
            New Trip Category
          </Label>
          <Input
            id={`${id}-name`}
            placeholder="Activities"
            autoComplete="off"
            value={name}
            onChange={(event) => setName(event.target.value)}
            {...marked("name")}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor={`${id}-planned`} className="text-caption text-moon-mist">
            Planned Amount (optional)
          </Label>
          <Input
            id={`${id}-planned`}
            inputMode="decimal"
            placeholder="0.00"
            autoComplete="off"
            value={planned}
            onChange={(event) => setPlanned(event.target.value)}
            {...marked("planned", "tabular-nums")}
          />
        </div>
      </div>
      <FieldError id={`${id}-error`} message={error?.message ?? null} />
      <OutlineButton type="submit" className="max-md:w-full md:self-start" disabled={pending}>
        {pending ? "Adding..." : "Add Trip Category"}
      </OutlineButton>
    </form>
  );
}

type TripCategoriesProps = {
  page: Pick<TripPage, "id" | "name" | "ordered">;
  show: (message: NoticeMessage | null) => void;
};

/** What the list's buttons send. A delete that takes something with it asks first. */
function useTripCategories({ page: { id: tripId, ordered }, show }: TripCategoriesProps) {
  const [askingId, setAskingId] = useState<string | null>(null);
  // A change shows at once and lasts until the server's list arrives. If the
  // server refuses it, React drops it and the stored list shows again.
  const [shown, change] = useOptimistic<readonly ShownCategory[], CategoryChange>(
    ordered,
    withCategoryChange,
  );
  const stored = (id: string) => ordered.find((category) => category.id === id);
  const remove = (id: string) => {
    const category = stored(id);
    return deleteTripCategoryAction(tripId, {
      id,
      shownTransactions: category?.transactions ?? 0,
      shownPlannedMinor: category?.plannedMinor ?? null,
    });
  };
  const list = useNamedList(
    {
      // The whole order it should have, so sending it again moves nothing twice.
      move: (id, direction) =>
        orderTripCategoriesAction(
          tripId,
          withCategoryChange(shown, { kind: "move", id, direction }).map((one) => one.id),
        ),
      rename: (id, name) => renameTripCategoryAction(tripId, { id, name }),
      remove,
    },
    { change, show },
  );

  return {
    shown,
    add: (name: string) => change({ kind: "add", name }),
    actions: {
      ...list,
      remove(id: string) {
        if (stored(id)?.asksBeforeDelete) setAskingId(id);
        else list.remove(id);
      },
    },
    // Looked up each time, so the question's count is the one that's stored now.
    asking: askingId === null ? undefined : stored(askingId),
    remove,
    stopAsking: () => setAskingId(null),
  };
}

/** The trip's own categories: their names, their order, and adding one. */
export function TripCategories({ page, show }: TripCategoriesProps) {
  const { shown, add, actions, asking, remove, stopAsking } = useTripCategories({ page, show });
  return (
    <section
      aria-label="Trip categories"
      className="overflow-hidden rounded-2xl bg-card shadow-glass">
      <div className="px-4 py-4 md:px-6 md:py-5">
        <h2 className="text-body font-medium text-ice-highlight">Trip Categories</h2>
        <p className="mt-0.5 text-caption text-muted-foreground">
          Only this trip uses them. Renaming one changes no budget category.
        </p>
      </div>
      {shown.length === 0 ? (
        <p className="px-4 pb-4 text-body-sm text-muted-foreground md:px-6 md:pb-5">
          No trip categories yet. Add one to plan what you spend.
        </p>
      ) : (
        <>
          <div className="hidden border-t border-border md:block">
            <NamedTable caption="Trip categories" categories={shown} actions={actions} />
          </div>
          <div className="px-2 pb-2 md:hidden">
            <NamedCards categories={shown} actions={actions} />
          </div>
        </>
      )}
      <AddTripCategoryForm tripId={page.id} onAdding={add} />
      {asking !== undefined && (
        <DeleteDialog
          title="Delete Trip Category"
          text={deleteTripCategoryText(asking, page.name)}
          onClose={stopAsking}
          send={() => remove(asking.id)}
          onDeleted={(notice) => {
            stopAsking();
            show({ tone: "done", text: notice });
          }}
        />
      )}
    </section>
  );
}
