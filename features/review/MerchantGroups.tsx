"use client";

import { useId, useOptimistic, useState } from "react";
import { ChevronRight } from "lucide-react";
import { OutlineButton } from "@/components/ui/action-buttons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Notice, useNotice, type NoticeMessage } from "@/components/ui/notice";
import { AmountWithOriginal } from "@/features/budget/ScreenParts";
import type { TransactionType } from "@/features/categorize/transactionType";
import { RuleDialog, type InboxRule, type RuleFormActions } from "@/features/rules/RuleDialog";
import type { RuleItem } from "@/features/rules/rules";
import { SplitRowDialog } from "@/features/splits/SplitRow";
import { EditRowDialog } from "@/features/transactions/EditRow";
import { EDIT_TYPE_OPTIONS, type RowEdit } from "@/features/transactions/rowEdits";
import { SplitButton } from "@/features/transactions/SplitSection";
import type { TransactionLine } from "@/features/transactions/transactionsScreenData";
import { useServerAction } from "@/hooks/use-server-action";
import { cn } from "@/lib/utils";
import { ChangeAllDialog, type LabelGroup } from "./ChangeAllDialog";
import { placeAfterAccept, type OpenPlace } from "./groupOrder";
import {
  groupList,
  openLine,
  withGroupChange,
  type GroupChange,
  type ShownGroup,
} from "./optimisticInbox";
import { offerText, storedRuleItem } from "./ruleDialogView";
import type { AcceptGroupResult, InboxRuleOffer } from "./ruleFromCorrection";
import { mergeUndo, type SortNotice, type SortUndo } from "./ruleSort";
import {
  acceptLabel,
  decisionEdit,
  rowSavedNotice,
  showsUse,
  START_DECISION,
  withDecisionType,
  type Decision,
} from "./reviewForm";
import type { MerchantGroup, ReviewInbox, Suggestion } from "./reviewInbox";

const FIELD_LABEL = "text-caption text-moon-mist";

/** What the merchant groups ask for: decisions on their rows, and the rules those lead to. */
export type MerchantGroupActions = RuleFormActions & {
  acceptGroup: (ids: string[], edit: RowEdit) => Promise<AcceptGroupResult>;
  labelGroup: LabelGroup;
  addRuleFromInbox: InboxRule["addRule"];
  sortByRule: InboxRule["sortByRule"];
  /** Deletes the rule the inbox added and puts back the rows it sorted. */
  undoRuleSort: (undo: SortUndo) => Promise<SortNotice>;
};

type Categories = ReviewInbox["categories"];
type ChangeRow = (line: TransactionLine) => void;
/** What the owner can open for one row of a group. */
type RowActions = { onChange: ChangeRow; onSplit: ChangeRow };

export function SuggestionLine({
  suggestion,
  shown,
  onUse,
  className,
}: {
  suggestion: Suggestion | null;
  shown: boolean;
  onUse: () => void;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex min-h-9 flex-wrap items-center gap-1.5 text-body-sm text-moon-mist empty:hidden",
        className,
      )}>
      {shown && suggestion !== null && (
        <>
          <span>{`Suggested: ${suggestion.name}`}</span>
          <button
            type="button"
            onClick={onUse}
            className="min-h-11 rounded-md px-1 font-medium text-foreground underline underline-offset-2 outline-none hover:text-white focus-visible:ring-2 focus-visible:ring-ring md:min-h-6">
            Use
          </button>
        </>
      )}
    </div>
  );
}

export function DecisionFields({
  decision,
  categories,
  fieldId,
  onChange,
}: {
  decision: Decision;
  categories: Categories;
  fieldId: string;
  onChange: (decision: Decision) => void;
}) {
  return (
    <div className="grid grid-cols-2 gap-3 @3xl:contents">
      <div className="min-w-0 space-y-1.5">
        <Label htmlFor={`${fieldId}-type`} className={FIELD_LABEL}>
          Type
        </Label>
        <NativeSelect
          id={`${fieldId}-type`}
          value={decision.type}
          onChange={(event) =>
            onChange(
              withDecisionType(decision, event.target.value as TransactionType),
            )
          }>
          {EDIT_TYPE_OPTIONS.map(({ value, label }) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </NativeSelect>
      </div>
      <div className="min-w-0 space-y-1.5">
        <Label htmlFor={`${fieldId}-category`} className={FIELD_LABEL}>
          Category
        </Label>
        <NativeSelect
          id={`${fieldId}-category`}
          value={decision.categoryId}
          disabled={decision.type !== "spending"}
          onChange={(event) =>
            onChange({ ...decision, categoryId: event.target.value })
          }>
          <option value="">Select a category</option>
          {categories.map(({ id, name }) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </NativeSelect>
      </div>
    </div>
  );
}

function changeLabel(line: TransactionLine): string {
  return `Change ${line.title} from ${line.date}`;
}

function ChangeButton({
  line,
  onChange,
}: {
  line: TransactionLine;
  onChange: ChangeRow;
}) {
  return (
    <OutlineButton
      aria-label={changeLabel(line)}
      className="md:h-8 md:px-3"
      onClick={() => onChange(line)}>
      Change
    </OutlineButton>
  );
}

function Title({ line }: { line: TransactionLine }) {
  return (
    <div className="min-w-0 [overflow-wrap:anywhere]">
      <div>{line.title}</div>
      {line.bankText !== null && (
        <div className="text-caption text-muted-foreground">{line.bankText}</div>
      )}
    </div>
  );
}

function Muted({ text }: { text: string | null }) {
  return text === null ? (
    <span className="text-muted-foreground">-</span>
  ) : (
    <>{text}</>
  );
}

const HEAD = "py-2 px-2 text-left font-medium";

function RowButtons({
  line,
  onChange,
  onSplit,
}: RowActions & { line: TransactionLine }) {
  return (
    <div className="flex shrink-0 flex-col items-end gap-1.5">
      <ChangeButton line={line} onChange={onChange} />
      <SplitButton line={line} onSplit={() => onSplit(line)} />
    </div>
  );
}

function GroupTable({
  rows,
  ...actions
}: RowActions & { rows: readonly TransactionLine[] }) {
  return (
    <div className="hidden overflow-x-auto rounded-xl bg-background shadow-hairline md:block">
      <table className="w-full min-w-[896px] table-fixed text-body-sm">
        <caption className="sr-only">Rows in this group, newest first</caption>
        <thead className="text-caption text-muted-foreground">
          <tr className="border-b border-border">
            <th scope="col" className={cn(HEAD, "w-[72px] pl-4")}>Date</th>
            <th scope="col" className={HEAD}>Description</th>
            <th scope="col" className={cn(HEAD, "w-[18%]")}>Purpose</th>
            <th scope="col" className={cn(HEAD, "w-28")}>Account</th>
            <th scope="col" className={cn(HEAD, "w-24")}>Bank Type</th>
            <th scope="col" className={cn(HEAD, "w-28")}>Bank Category</th>
            <th scope="col" className={cn(HEAD, "w-28 text-right")}>Amount</th>
            <th scope="col" className={cn(HEAD, "w-[112px] pr-4 text-right")}>
              Actions
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((line) => (
            <tr key={line.id} className="border-b border-border align-top last:border-b-0">
              <td className="py-2.5 pr-2 pl-4 text-muted-foreground">{line.date}</td>
              <td className="px-2 py-2.5">
                <Title line={line} />
              </td>
              <td className="px-2 py-2.5 text-moon-mist [overflow-wrap:anywhere]">
                <Muted text={line.purpose} />
              </td>
              <td className="px-2 py-2.5 text-moon-mist [overflow-wrap:anywhere]">
                {line.account}
              </td>
              <td className="px-2 py-2.5 font-eyebrow text-caption text-moon-mist [overflow-wrap:anywhere]">
                <Muted text={line.bankType} />
              </td>
              <td className="px-2 py-2.5 text-moon-mist [overflow-wrap:anywhere]">
                <Muted text={line.bankCategory} />
              </td>
              <td className="px-2 py-2.5 text-right">
                <AmountWithOriginal line={line} />
              </td>
              <td className="py-1.5 pr-4 pl-2 text-right">
                <RowButtons line={line} {...actions} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function bankDetails(line: TransactionLine): string {
  return [line.purpose, line.bankType, line.bankCategory]
    .filter((part) => part !== null && part !== "")
    .join(" · ");
}

function GroupList({
  rows,
  ...actions
}: RowActions & { rows: readonly TransactionLine[] }) {
  return (
    <ul aria-label="Rows in this group" className="divide-y divide-border text-body-sm md:hidden">
      {rows.map((line) => (
        <li key={line.id} className="flex flex-col gap-1.5 py-3">
          <div className="flex items-start justify-between gap-3">
            <Title line={line} />
            <div className="shrink-0 text-right">
              <AmountWithOriginal line={line} />
            </div>
          </div>
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0 text-caption text-muted-foreground [overflow-wrap:anywhere]">
              <div>{`${line.date} · ${line.account}`}</div>
              {bankDetails(line) !== "" && <div>{bankDetails(line)}</div>}
            </div>
            <RowButtons line={line} {...actions} />
          </div>
        </li>
      ))}
    </ul>
  );
}

function GroupButton({
  group,
  open,
  panelId,
  onToggle,
}: {
  group: MerchantGroup;
  open: boolean;
  panelId: string;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      aria-expanded={open}
      aria-controls={panelId}
      onClick={onToggle}
      className="grid min-h-16 w-full grid-cols-[20px_minmax(0,1fr)_auto] items-center gap-x-3 px-4 py-2 text-left outline-none hover:bg-frost-wash focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset md:min-h-14 md:px-6 @2xl:grid-cols-[20px_minmax(0,1fr)_80px_112px_176px]">
      <ChevronRight
        className={cn(
          "size-4 text-moon-mist transition-transform motion-reduce:transition-none",
          open && "rotate-90",
        )}
        strokeWidth={1.5}
        aria-hidden="true"
      />
      <span className="min-w-0">
        <span className="block font-eyebrow text-body-sm text-foreground [overflow-wrap:anywhere]">
          {group.name}
        </span>
        <span className="block text-caption text-muted-foreground @2xl:hidden">
          {group.phoneDetail}
        </span>
        <span className="hidden text-caption text-muted-foreground @2xl:block">
          {group.detail}
        </span>
      </span>
      <span className="hidden text-right text-caption text-muted-foreground @2xl:block">
        {group.countText}
      </span>
      <span className="text-right text-body-sm tabular-nums">{group.total}</span>
      <span className="hidden justify-self-end @2xl:block">
        {group.suggestion !== null && (
          <Badge quiet>{group.suggestion.name}</Badge>
        )}
      </span>
    </button>
  );
}

function OpenGroup({
  group,
  categories,
  panelId,
  pending,
  onAccept,
  onChangeAll,
  onChange,
  onSplit,
}: RowActions & {
  group: MerchantGroup;
  categories: Categories;
  panelId: string;
  pending: boolean;
  onAccept: (edit: RowEdit) => void;
  onChangeAll: () => void;
}) {
  const [decision, setDecision] = useState(START_DECISION);
  const fieldId = useId();
  const edit = decisionEdit(decision);

  return (
    <div
      id={panelId}
      className="@container flex flex-col gap-4 border-t border-border bg-frost-wash px-4 pt-3 pb-4 md:px-6 md:pt-4 md:pb-5">
      {/* One row where the card has room for it. The sidebar takes some of the window. */}
      <div className="grid grid-cols-[minmax(0,1fr)] gap-3 @3xl:grid-cols-[148px_220px_minmax(0,1fr)_auto] @3xl:items-end">
        <DecisionFields
          decision={decision}
          categories={categories}
          fieldId={fieldId}
          onChange={setDecision}
        />
        <SuggestionLine
          // Empty, it still holds its grid cell, so Accept stays at the end.
          className="order-first @3xl:order-none @3xl:empty:flex"
          suggestion={group.suggestion}
          shown={showsUse(decision, group.suggestion)}
          onUse={() =>
            group.suggestion !== null &&
            setDecision({
              type: "spending",
              categoryId: group.suggestion.categoryId,
            })
          }
        />
        <div className="grid grid-cols-2 gap-3 md:flex md:justify-end md:gap-2">
          <OutlineButton disabled={pending} onClick={onChangeAll}>
            Change All
          </OutlineButton>
          <Button
            type="button"
            className="h-11 w-full md:h-9 md:w-auto"
            disabled={edit === null || pending}
            onClick={() => edit !== null && onAccept(edit)}>
            {pending ? "Saving..." : acceptLabel(group.count)}
          </Button>
        </div>
      </div>
      <GroupTable rows={group.rows} onChange={onChange} onSplit={onSplit} />
      <GroupList rows={group.rows} onChange={onChange} onSplit={onSplit} />
    </div>
  );
}

/**
 * What the notice holds: a message, and the actions it offers while it shows.
 * A rule offer keeps the plain result for Skip.
 */
type InboxNotice = NoticeMessage & {
  offer?: { rule: InboxRuleOffer; plain: string };
  undo?: SortUndo | null;
  sortRest?: SortNotice["sortRest"];
};

type SortRest = NonNullable<SortNotice["sortRest"]>;

/** The Add Rule dialog for an offer, or Edit Rule for the earlier rule it names. */
type RuleDialogTarget = { offer: InboxRuleOffer } | { earlier: RuleItem } | null;

function fromSort(notice: SortNotice): InboxNotice {
  return {
    tone: notice.tone,
    text: notice.text,
    undo: notice.undo,
    sortRest: notice.sortRest,
  };
}

function NoticeActions({
  notice,
  pending,
  onAddRule,
  onSkip,
  onSortRest,
  onUndo,
}: {
  notice: InboxNotice | null;
  pending: boolean;
  onAddRule: (offer: InboxRuleOffer) => void;
  onSkip: (plain: string) => void;
  onSortRest: (target: SortRest) => void;
  onUndo: (undo: SortUndo) => void;
}) {
  if (notice === null) return null;
  const { offer, sortRest, undo } = notice;
  if (offer === undefined && !sortRest && !undo) return null;

  return (
    <>
      {offer !== undefined && (
        <>
          <OutlineButton disabled={pending} onClick={() => onAddRule(offer.rule)}>
            Add Rule...
          </OutlineButton>
          <Button
            type="button"
            variant="ghost"
            className="h-11 md:h-9"
            disabled={pending}
            onClick={() => onSkip(offer.plain)}>
            Skip
          </Button>
        </>
      )}
      {sortRest && (
        <OutlineButton disabled={pending} onClick={() => onSortRest(sortRest)}>
          {pending ? "Sorting..." : "Sort the Rest"}
        </OutlineButton>
      )}
      {undo && (
        <Button
          type="button"
          variant="ghost"
          className="h-11 md:h-9"
          disabled={pending}
          onClick={() => onUndo(undo)}>
          Undo
        </Button>
      )}
    </>
  );
}

/**
 * One group is open at a time, so the screen has one Accept. When the open
 * group is accepted it leaves the list at once, and the largest one left opens;
 * the notice, and any rule it offers, wait for the server. After a rule sorts
 * rows, the notice offers Undo until the next accept or saved row replaces it.
 * While a group is open it keeps its place, even when a saved row drops its
 * count.
 */
export function MerchantGroups({
  groups,
  categories,
  actions,
}: {
  groups: readonly MerchantGroup[];
  categories: Categories;
  actions: MerchantGroupActions;
}) {
  // Undefined opens the largest group, which is first. A place holds the open
  // group where it was opened, so a save that drops its count can't move it.
  const [openPlace, setOpenPlace] = useState<OpenPlace | null | undefined>(
    undefined,
  );
  const [changing, setChanging] = useState<TransactionLine | null>(null);
  const [splitting, setSplitting] = useState<TransactionLine | null>(null);
  // The key of the group Change All is open for.
  const [labeling, setLabeling] = useState<string | null>(null);
  const { message, show: setMessage, region } = useNotice<InboxNotice>();
  const [ruleTarget, setRuleTarget] = useState<RuleDialogTarget>(null);
  const { pending, run } = useServerAction();
  const panelPrefix = useId();
  // What's sent shows at once and lasts until the server's inbox arrives. If
  // the server refuses it, React drops it and the stored groups show again.
  const [optimisticGroups, change] = useOptimistic(
    groups as readonly ShownGroup[],
    (current: readonly ShownGroup[], sent: GroupChange) =>
      withGroupChange(current, sent, categories),
  );
  const { items, shown } = groupList(optimisticGroups, openPlace);

  /** Where a group sits largest first, which is where it's held once open. */
  const placeOf = (group: MerchantGroup): OpenPlace => ({
    key: group.key,
    index: shown.findIndex(({ key }) => key === group.key),
  });

  /** The largest group opens by itself, so it's held before anything saves. */
  function hold(group: MerchantGroup) {
    setOpenPlace((place) => (place?.key === group.key ? place : placeOf(group)));
  }

  // All looked up each time, so a save shows what's now stored.
  const storedRows = groups.flatMap(({ rows }) => rows);
  const labelingGroup =
    labeling === null ? null : (groups.find(({ key }) => key === labeling) ?? null);

  function accept(group: MerchantGroup, edit: RowEdit) {
    setMessage(null);
    // Held, so a refused accept brings the group back open where it was.
    hold(group);
    run(
      () => actions.acceptGroup(group.rows.map(({ id }) => id), edit),
      (result) => {
        if (!result.ok) {
          // Another group can be open by now, so the notice names this one.
          setMessage({ tone: "error", lead: group.name, text: result.message });
          return;
        }
        setOpenPlace((place) => placeAfterAccept(place, group.key));
        setMessage(
          "offer" in result
            ? {
                tone: "done",
                lead: result.offer.name,
                text: offerText(result.offer),
                offer: { rule: result.offer, plain: result.notice },
              }
            : { tone: "done", text: result.notice },
        );
      },
      () => change({ kind: "accept", key: group.key }),
    );
  }

  function sortRest(target: SortRest) {
    const before = message?.undo ?? null;
    run(
      async () => ({
        ok: true as const,
        sorted: await actions.sortByRule(target.ruleId, target.created),
      }),
      (result) => {
        if (!result.ok) {
          setMessage({ tone: "error", text: result.message, undo: before, sortRest: target });
          return;
        }
        const next = fromSort(result.sorted);
        const undo =
          before !== null && next.undo
            ? mergeUndo(before, next.undo)
            : (next.undo ?? before);
        setMessage({ ...next, undo });
      },
    );
  }

  function undo(token: SortUndo) {
    run(
      async () => ({ ok: true as const, sorted: await actions.undoRuleSort(token) }),
      (result) => {
        if (result.ok) setMessage(fromSort(result.sorted));
        else setMessage({ tone: "error", text: result.message, undo: token });
      },
    );
  }

  const earlierItem = (offer: InboxRuleOffer, ruleId: string) =>
    storedRuleItem(offer, categories, ruleId);

  return (
    <>
      <Notice
        message={message}
        region={region}
        actions={
          <NoticeActions
            notice={message}
            pending={pending}
            onAddRule={(offer) => setRuleTarget({ offer })}
            onSkip={(plain) => setMessage({ tone: "done", text: plain })}
            onSortRest={sortRest}
            onUndo={undo}
          />
        }
      />
      <section
        aria-label="Merchants"
        // Busy while a save that already shows is still on its way to the server.
        aria-busy={pending || undefined}
        className="@container overflow-hidden rounded-2xl bg-card shadow-glass">
        {shown.length === 0 && (
          <p className="px-6 py-12 text-center text-body-sm text-moon-mist">
            All merchants are reviewed.
          </p>
        )}
        {items.length > 0 && (
          <ul className="divide-y divide-border">
            {items.map(({ group, open, hidden }, index) => {
              // A merchant key can hold spaces, which an ID can't.
              const panelId = `${panelPrefix}-group-${index}`;
              return (
                // A group being accepted stays mounted, hidden, so a refused
                // accept brings it back with the owner's choice in place.
                <li key={group.key} hidden={hidden}>
                  <GroupButton
                    group={group}
                    open={open}
                    panelId={panelId}
                    onToggle={() => setOpenPlace(open ? null : placeOf(group))}
                  />
                  {open && (
                    <OpenGroup
                      key={group.key}
                      group={group}
                      categories={categories}
                      panelId={panelId}
                      pending={pending}
                      onAccept={(edit) => accept(group, edit)}
                      onChangeAll={() => {
                        hold(group);
                        setLabeling(group.key);
                      }}
                      onChange={(line) => {
                        hold(group);
                        setChanging(line);
                      }}
                      onSplit={(line) => {
                        hold(group);
                        setSplitting(line);
                      }}
                    />
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>
      {/* These dialogs stay open, saving, until the server answers. The rows
          behind them show a new title as it's sent. */}
      <EditRowDialog
        line={openLine(storedRows, changing)}
        categories={categories}
        onClose={() => setChanging(null)}
        onSaved={(line) => setMessage(rowSavedNotice(line))}
        onSaving={({ id, edit }) => change({ kind: "edit", id, edit })}
        onSplit={(notice) => setMessage({ tone: "done", text: notice })}
      />
      <SplitRowDialog
        line={openLine(storedRows, splitting)}
        categories={categories}
        onClose={() => setSplitting(null)}
        onDone={(notice) => {
          setMessage({ tone: "done", text: notice });
          setSplitting(null);
        }}
      />
      <ChangeAllDialog
        group={labelingGroup}
        labelGroup={actions.labelGroup}
        onClose={() => setLabeling(null)}
        onSaved={(notice) => setMessage({ tone: "done", text: notice })}
        onSaving={(key, label) => change({ kind: "label", key, label })}
      />
      {ruleTarget !== null && "offer" in ruleTarget ? (
        <RuleDialog
          actions={actions}
          target="new"
          categories={categories}
          onClose={() => setRuleTarget(null)}
          inbox={{
            offer: ruleTarget.offer,
            addRule: actions.addRuleFromInbox,
            sortByRule: actions.sortByRule,
            onSaved: (notice) => {
              setRuleTarget(null);
              setMessage(fromSort(notice));
            },
            onEditEarlier: (ruleId) => {
              const item = earlierItem(ruleTarget.offer, ruleId);
              setRuleTarget(item === null ? null : { earlier: item });
            },
          }}
        />
      ) : (
        <RuleDialog
          actions={actions}
          target={ruleTarget === null ? null : ruleTarget.earlier}
          categories={categories}
          onClose={() => setRuleTarget(null)}
        />
      )}
    </>
  );
}
