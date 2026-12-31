import type { Dispatch } from "react";
import { CircleAlert, CircleCheck, X } from "lucide-react";
import { IconButton, OutlineButton } from "@/components/ui/action-buttons";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { glassField, NativeSelect } from "@/components/ui/native-select";
import { FieldError } from "@/components/ui/notice";
import { LABEL_LIMIT } from "@/features/transactions/rowEdits";
import { useSettledError } from "@/hooks/use-settled-error";
import { cn } from "@/lib/utils";
import { PartTripFields } from "./PartTripFields";
import { namesUsed } from "./pastBills";
import {
  PERSONAL_CHOICE,
  type DraftPart,
  type SplitForm,
  type SplitFormAction,
  type SplitView,
} from "./splitForm";
import {
  addOfferedLabel,
  offeredText,
  overText,
  partTitle,
  sizeText,
  suggestedText,
} from "./splitTexts";
import type { controlIds } from "./useSplitRow";

type Categories = readonly { id: string; name: string }[];
type Change = Dispatch<SplitFormAction>;
type Ids = ReturnType<typeof controlIds>;

const CAPTION = "text-caption text-muted-foreground";
const LINK_BUTTON = "h-11 px-2 text-caption md:h-7";

/** How the panel looks and what it says, for what's still to split. */
function lookOf(left: number) {
  if (left < 0) {
    return { text: "Over the charge by", tone: "text-ember-glow", bar: "bg-ember-glow" };
  }
  if (left === 0) {
    return { text: "Everything is split", tone: "text-deep-teal", bar: "bg-deep-teal" };
  }
  return { text: "Left to split", tone: "text-ice-highlight", bar: "bg-blueprint-blue" };
}

/** How much of the charge is still to split. It stays in view while the parts scroll. */
export function LeftToSplit({ form, view }: { form: SplitForm; view: SplitView }) {
  const { left, percent, overBy } = view;
  const { text, tone, bar } = lookOf(left.minor);
  return (
    <div className="sticky -top-6 z-10 -mx-6 flex flex-col gap-2 bg-popover px-6 py-3">
      <div role="status" className="flex flex-col gap-1">
        <p className="flex items-center justify-between gap-3">
          <span className="flex items-center gap-1.5 text-body-sm text-moon-mist">
            {left.minor < 0 && (
              <CircleAlert className={cn("size-4 shrink-0", tone)} strokeWidth={1.5} aria-hidden="true" />
            )}
            {left.minor === 0 && (
              <CircleCheck className={cn("size-4 shrink-0", tone)} strokeWidth={1.5} aria-hidden="true" />
            )}
            {text}
          </span>
          <span className={cn("text-subheading font-medium tabular-nums", tone)}>{sizeText(left)}</span>
        </p>
        {overBy !== null && (
          <p className="text-caption text-moon-mist">
            {overText(form.parts[overBy], overBy, left)}
          </p>
        )}
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden="true">
        <div
          className={cn(
            "h-full rounded-full transition-[width] motion-reduce:transition-none",
            bar,
          )}
          style={{ width: `${percent}%` }}
        />
      </div>
    </div>
  );
}

type PartProps = {
  form: SplitForm;
  view: SplitView;
  categories: Categories;
  ids: Ids;
  namesId: string;
  change: Change;
};

/** Where a part was suggested from, and the button that puts what's left on it. */
function PartNotes({
  form,
  view,
  part,
  index,
  change,
}: Pick<PartProps, "form" | "view" | "change"> & { part: DraftPart; index: number }) {
  if (part.seenOn.length === 0) return null;
  const give = `Add ${sizeText(view.left)} Here`;
  return (
    <div className="flex flex-wrap items-center gap-x-3">
      <span className={CAPTION}>{suggestedText(part.seenOn, form.bill)}</span>
      {view.parts[index].canTakeLeft && (
        <Button
          type="button"
          variant="ghost"
          aria-label={`${give}, to ${partTitle(part, index)}`}
          className={LINK_BUTTON}
          onClick={() => change({ do: "give", key: part.key })}>
          {give}
        </Button>
      )}
    </div>
  );
}

/** One part's fields. Each is named by its part, because every part has the same ones. */
function PartFields({
  part,
  index,
  ...props
}: PartProps & { part: DraftPart; index: number }) {
  const { form, view, categories, ids, namesId, change } = props;
  const { key } = part;
  const title = partTitle(part, index);
  const labelId = ids.label(key);
  const { error, typing } = useSettledError(view.parts[index].error);
  return (
    <li className="grid grid-cols-[112px_minmax(0,1fr)_44px] gap-2 border-t border-border py-3 first:border-t-0 md:grid-cols-[minmax(0,1fr)_112px_224px_32px]">
      <Input
        id={labelId}
        aria-label={`Label of part ${index + 1}`}
        className={cn(glassField, "col-span-2 md:col-span-1")}
        maxLength={LABEL_LIMIT}
        placeholder="What was it?"
        autoComplete="off"
        list={namesId}
        value={part.name}
        onChange={(event) => change({ do: "name", key, name: event.target.value })}
      />
      <Input
        aria-label={`Amount of ${title}`}
        className={cn(glassField, "text-right tabular-nums")}
        inputMode="decimal"
        placeholder="0.00"
        autoComplete="off"
        value={part.amount}
        aria-invalid={error !== null || undefined}
        aria-describedby={`${labelId}-error`}
        onChange={(event) => change({ do: "amount", key, amount: event.target.value })}
        {...typing}
      />
      <NativeSelect
        id={ids.category(key)}
        aria-label={`Category of ${title}`}
        className="col-span-2 md:col-span-1"
        value={part.choice}
        onChange={(event) => change({ do: "choice", key, choice: event.target.value })}>
        <option value="">Select a category</option>
        {categories.map(({ id, name }) => (
          <option key={id} value={id}>
            {name}
          </option>
        ))}
        <option value={PERSONAL_CHOICE}>Personal, not in the budget</option>
      </NativeSelect>
      <PartTripFields
        title={title}
        trip={view.parts[index].trip}
        choices={form.trips?.choices ?? []}
        onChange={(trip) => change({ do: "trip", key, trip })}
      />
      {/* Beside the label on a phone, and reached after the part's fields everywhere. */}
      <IconButton
        label={`Remove ${title}`}
        icon={X}
        className="col-start-3 row-start-1 md:col-start-4 md:mt-0.5"
        onClick={() => change({ do: "remove", key })}
      />
      <div className="col-span-full">
        <FieldError id={`${labelId}-error`} message={error} />
        <PartNotes {...props} part={part} index={index} />
      </div>
    </li>
  );
}

export function PartList(props: PartProps) {
  const { form, namesId } = props;
  return (
    <>
      <ul aria-label="Parts">
        {form.parts.map((part, index) => (
          <PartFields key={part.key} part={part} index={index} {...props} />
        ))}
      </ul>
      <datalist id={namesId}>
        {form.history !== null &&
          namesUsed(form.bill, form.history).map((name) => <option key={name} value={name} />)}
      </datalist>
    </>
  );
}

/** What the shop's bills suggest and the owner decides on. */
export function OfferedParts({
  form,
  view: { offered },
  change,
}: Pick<PartProps, "form" | "view" | "change">) {
  if (offered.length === 0) return null;
  return (
    <ul
      aria-label="From earlier bills"
      className="divide-y divide-border rounded-xl bg-frost-wash px-4 shadow-hairline">
      {offered.map(({ part, seenOn }) => (
        <li key={JSON.stringify(part)} className="flex items-center justify-between gap-3 py-1">
          <span className="min-w-0 text-caption text-moon-mist [overflow-wrap:anywhere]">
            {offeredText(part, seenOn, form.bill)}
          </span>
          <Button
            type="button"
            variant="ghost"
            aria-label={addOfferedLabel(part)}
            className={LINK_BUTTON}
            onClick={() => change({ do: "addSuggested", part })}>
            Add
          </Button>
        </li>
      ))}
    </ul>
  );
}

/** Adds a part, or settles what's left or over in one click. */
export function PartButtons({
  view: { left, canAddLeft, canSpread, canTakeOff },
  ids,
  startsHere,
  change,
}: Pick<PartProps, "view" | "ids" | "change"> & {
  /**
   * Focus starts on Add Part. In the first label, letters typed as the bills
   * arrive would go into a name they had just filled in.
   */
  startsHere: boolean;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      <OutlineButton
        id={ids.add}
        data-first-focus={startsHere || undefined}
        onClick={() => change({ do: "add" })}>
        Add Part
      </OutlineButton>
      {canAddLeft && (
        <OutlineButton onClick={() => change({ do: "addLeft" })}>
          Add What&apos;s Left
        </OutlineButton>
      )}
      {canSpread && (
        <OutlineButton onClick={() => change({ do: "spread" })}>
          Spread What&apos;s Left
        </OutlineButton>
      )}
      {canTakeOff && (
        <OutlineButton onClick={() => change({ do: "takeOff" })}>
          {`Take ${sizeText(left)} Off the Largest Part`}
        </OutlineButton>
      )}
    </div>
  );
}
