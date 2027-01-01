"use client";

import {
  memo,
  useDeferredValue,
  useMemo,
  useOptimistic,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { useSearchParams } from "next/navigation";
import { List } from "lucide-react";
import { IntentLink } from "@/components/intent-link";
import { PageFrame } from "@/components/page-frame";
import { OutlineButton } from "@/components/ui/action-buttons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { glassField, NativeSelect } from "@/components/ui/native-select";
import { Notice, useNotice, type NoticeMessage } from "@/components/ui/notice";
import { MonthControl } from "@/features/budget/ScreenControls";
import { AmountWithOriginal, EmptyPanel } from "@/features/budget/ScreenParts";
import { TYPE_OPTIONS } from "@/features/rules/rules";
import { SplitRowDialog } from "@/features/splits/SplitRow";
import { AddToTrip, type AddToTripActions } from "@/features/trips/AddToTrip";
import { cn } from "@/lib/utils";
import { CheckField } from "./CheckField";
import { EditRowDialog } from "./EditRow";
import {
  clearFilters,
  showsCategoryFilter,
  transactionsView,
  withType,
  type EmptyState,
  type TransactionFilters,
} from "./filterTransactions";
import { LinkNotes, LinkTag, ReimbursementTag } from "./LinkTags";
import { withRowEdit, type RowEditChange } from "./optimisticRows";
import { RowEditActionsProvider, type RowEditActions } from "./rowEditActions";
import { isSelected, useRowSelection } from "./rowSelection";
import { SelectRow } from "./SelectRow";
import { partsText, rowKey, SplitProblem, useRowParts } from "./SplitParts";
import { SplitButton } from "./SplitSection";
import type {
  TransactionLine,
  TransactionsScreenData,
} from "./transactionsScreenData";
import {
  carriedTransactionFilters,
  paramsOf,
  transactionsHref,
} from "./transactionsParams";
import { useTransactionFilters } from "./useTransactionFilters";

const GHOST_PILL =
  "h-11 bg-frost-wash text-white shadow-hairline hover:bg-accent md:h-9";

export function TransactionFiltersBar({
  filters,
  accounts,
  categories,
  onChange,
}: {
  filters: TransactionFilters;
  accounts: TransactionsScreenData["accounts"];
  categories: TransactionsScreenData["categories"];
  onChange: (filters: TransactionFilters) => void;
}) {
  return (
    <div className="flex flex-col gap-3 md:flex-row md:flex-wrap md:items-center">
      <Input
        type="search"
        aria-label="Search this month"
        placeholder="Search this month"
        value={filters.search}
        onChange={(event) =>
          onChange({ ...filters, search: event.target.value })
        }
        className={cn(glassField, "md:w-auto md:min-w-[200px] md:flex-1")}
      />
      <div className="grid grid-cols-2 gap-3 md:contents">
        <NativeSelect
          aria-label="Account"
          value={filters.accountId}
          onChange={(event) =>
            onChange({ ...filters, accountId: event.target.value })
          }
          className="md:w-[168px]">
          <option value="">All Accounts</option>
          {accounts.map(({ id, name }) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </NativeSelect>
        <NativeSelect
          aria-label="Type"
          value={filters.type}
          onChange={(event) =>
            onChange(
              withType(
                filters,
                event.target.value as TransactionFilters["type"],
              ),
            )
          }
          className="md:w-[148px]">
          <option value="">All Types</option>
          {TYPE_OPTIONS.map(({ value, label }) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </NativeSelect>
      </div>
      {showsCategoryFilter(filters) && (
        <NativeSelect
          aria-label="Category"
          value={filters.categoryId}
          onChange={(event) =>
            onChange({ ...filters, categoryId: event.target.value })
          }
          className="md:w-[172px]">
          <option value="">All Categories</option>
          {categories.map(({ id, name }) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </NativeSelect>
      )}
      <div className="flex items-center justify-between gap-3 md:contents">
        <CheckField
          label="Needs Review"
          checked={filters.needsReview}
          onChange={(needsReview) => onChange({ ...filters, needsReview })}
        />
        <CheckField
          label="Show Hidden"
          checked={filters.showHidden}
          onChange={(showHidden) => onChange({ ...filters, showHidden })}
        />
      </div>
    </div>
  );
}

function Muted({ text }: { text: string }) {
  return <span className="text-muted-foreground">{text}</span>;
}

function countedOf({ links }: TransactionLine): string | null {
  return links?.kind === "payment" ? links.counted : null;
}

function RowTitle({ line }: { line: TransactionLine }) {
  return (
    <div className="min-w-0 [overflow-wrap:anywhere]">
      <div>{line.title}</div>
      {line.bankText !== null && (
        <div className="text-caption text-muted-foreground">
          {line.bankText}
        </div>
      )}
      <LinkNotes links={line.links} />
      <SplitProblem split={line.split} />
      {line.hidden && (
        <div className="text-caption text-muted-foreground">Hidden</div>
      )}
    </div>
  );
}

function TypeCell({ line }: { line: TransactionLine }) {
  if (line.typeLabel !== null) return <Badge quiet>{line.typeLabel}</Badge>;
  return line.needsReview ? <Badge>Needs Review</Badge> : <Muted text="-" />;
}

function CategoryText({ line }: { line: TransactionLine }) {
  if (line.type === "spending" && line.needsReview) {
    return <Badge>Needs Review</Badge>;
  }
  if (line.paired) return <LinkTag text="Paired" />;
  if (line.split !== undefined) return <Badge quiet>{partsText(line.split)}</Badge>;
  if (line.type === null) return null;
  return line.category === null ? <Muted text="-" /> : line.category;
}

/** A payment's tag goes under its category. A reimbursement has none, so its tag takes the place. */
function CategoryCell({ line }: { line: TransactionLine }) {
  const { links } = line;
  if (links?.kind === "reimbursement" && links.paysBack.length > 0) {
    return <ReimbursementTag links={links} />;
  }
  if (links?.kind !== "payment") return <CategoryText line={line} />;
  return (
    <>
      <div>
        <CategoryText line={line} />
      </div>
      <ReimbursementTag links={links} />
    </>
  );
}

type EditRow = (id: string) => void;

export function EditButton({
  line,
  onEdit,
}: {
  line: TransactionLine;
  onEdit: EditRow;
}) {
  return (
    <OutlineButton
      aria-label={`Edit ${line.title}`}
      className="md:h-8 md:px-3"
      onClick={() => onEdit(line.id)}>
      Edit
    </OutlineButton>
  );
}

/**
 * Where the table takes over from the cards: Tailwind's `md`. The server can't
 * know the screen, so it sends both, and CSS shows one. Once the page runs in
 * a browser, only the one that shows is kept, so a filter re-renders one list.
 */
const LAPTOP = "(min-width: 48rem)";

type Layout = "both" | "table" | "cards";

function watchLayout(onChange: () => void): () => void {
  const query = window.matchMedia(LAPTOP);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

function browserLayout(): Layout {
  return window.matchMedia(LAPTOP).matches ? "table" : "cards";
}

function serverLayout(): Layout {
  return "both";
}

/** "both" on the server and while hydrating, so the first render matches its HTML. */
function useLayout(): Layout {
  return useSyncExternalStore(watchLayout, browserLayout, serverLayout);
}

type RowActions = {
  onEdit: EditRow;
  /** Opens the Split form, on a row that has the button. */
  onSplit: EditRow;
  /** By ID. A row that was split since can still be among them. */
  selectedIds: ReadonlySet<string>;
  onSelect: (id: string, on: boolean) => void;
};

type RowProps = RowActions & { line: TransactionLine };

/** Keeps every control in a row that gets the keyboard clear of the bar at the foot of the screen. */
const CLEAR_OF_BAR = "[&_:is(a,button,input)]:scroll-mb-28";

function RowButtons({ line, onEdit, onSplit, selectedIds, onSelect }: RowProps) {
  return (
    <div className="flex shrink-0 flex-col items-end gap-1.5">
      <div className="flex items-center gap-1">
        <SelectRow line={line} selected={isSelected(line, selectedIds)} onSelect={onSelect} />
        <EditButton line={line} onEdit={onEdit} />
      </div>
      <SplitButton line={line} onSplit={() => onSplit(line.id)} />
    </div>
  );
}

/** One bank row, and under it the parts of a split one while they're open. */
function TableRow({ line, ...actions }: RowProps) {
  const { toggle, list } = useRowParts(line);
  return (
    <>
      <tr
        className={cn(
          "border-b border-border align-top last:border-b-0",
          isSelected(line, actions.selectedIds) && "bg-frost-wash",
          line.hidden && "opacity-60",
        )}>
        <td className="py-2.5 pr-2 pl-6 text-muted-foreground">{line.date}</td>
        <td className="px-2 py-2.5">
          <RowTitle line={line} />
          {toggle}
        </td>
        <td className="px-2 py-2.5 text-moon-mist [overflow-wrap:anywhere]">
          {line.account}
        </td>
        <td className="px-2 py-2.5">
          <TypeCell line={line} />
        </td>
        <td className="px-2 py-2.5 [overflow-wrap:anywhere]">
          <CategoryCell line={line} />
        </td>
        <td className="px-2 py-2.5 text-right">
          <AmountWithOriginal line={line} counted={countedOf(line)} />
        </td>
        <td className="py-1.5 pr-6 pl-2 text-right">
          <RowButtons line={line} {...actions} />
        </td>
      </tr>
      {list !== null && (
        <tr
          className={cn(
            "border-b border-border bg-frost-wash last:border-b-0",
            line.hidden && "opacity-60",
          )}>
          <td />
          <td colSpan={5} className="px-2 py-1">
            {list}
          </td>
          <td />
        </tr>
      )}
    </>
  );
}

function TransactionTable({
  lines,
  alone,
  ...actions
}: RowActions & {
  lines: readonly TransactionLine[];
  /** Rendered without the cards, so it needs no CSS to hide it on a phone. */
  alone: boolean;
}) {
  return (
    <section
      aria-label="Transactions"
      className={cn(
        "overflow-hidden rounded-2xl bg-card shadow-glass",
        !alone && "hidden md:block",
      )}>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[916px] table-fixed text-body-sm">
          <caption className="sr-only">
            Transactions for the month, newest first
          </caption>
          <thead className="bg-background text-caption text-muted-foreground">
            <tr className="border-b border-border">
              <th scope="col" className="w-[88px] py-2.5 pr-2 pl-6 text-left font-medium">
                Date
              </th>
              <th scope="col" className="px-2 py-2.5 text-left font-medium">
                Description
              </th>
              <th scope="col" className="w-32 px-2 py-2.5 text-left font-medium">
                Account
              </th>
              <th scope="col" className="w-32 px-2 py-2.5 text-left font-medium">
                Type
              </th>
              <th scope="col" className="w-36 px-2 py-2.5 text-left font-medium">
                Category
              </th>
              <th scope="col" className="w-36 px-2 py-2.5 text-right font-medium">
                Amount
              </th>
              <th scope="col" className="w-[144px] py-2.5 pr-6 pl-2 text-right font-medium">
                Actions
              </th>
            </tr>
          </thead>
          <tbody className={CLEAR_OF_BAR}>
            {lines.map((line) => (
              <TableRow key={rowKey(line)} line={line} {...actions} />
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function CardRow({ line, ...actions }: RowProps) {
  const { toggle, list } = useRowParts(line);
  return (
    <li
      className={cn(
        "flex flex-col gap-2 px-4 py-3",
        isSelected(line, actions.selectedIds) && "bg-frost-wash",
        line.hidden && "opacity-60",
      )}>
      <div className="flex items-start justify-between gap-3">
        <RowTitle line={line} />
        <div className="shrink-0 text-right">
          <AmountWithOriginal line={line} counted={countedOf(line)} />
        </div>
      </div>
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0 text-caption text-muted-foreground [overflow-wrap:anywhere]">
          {`${line.date} · ${line.account}`}
        </div>
        <RowButtons line={line} {...actions} />
      </div>
      <div className="flex flex-wrap gap-1.5 empty:hidden">
        {line.needsReview && <Badge>Needs Review</Badge>}
        {line.typeLabel !== null && <Badge quiet>{line.typeLabel}</Badge>}
        {line.category !== null && (
          <Badge quiet className="[overflow-wrap:anywhere]">
            {line.category}
          </Badge>
        )}
        {line.paired && <Badge quiet>Paired</Badge>}
        <ReimbursementTag links={line.links} />
      </div>
      {toggle}
      {list}
    </li>
  );
}

function TransactionCards({
  lines,
  alone,
  ...actions
}: RowActions & {
  lines: readonly TransactionLine[];
  /** Rendered without the table, so it needs no CSS to hide it on a laptop. */
  alone: boolean;
}) {
  return (
    <section
      aria-label="Transactions"
      className={cn(
        "overflow-hidden rounded-2xl bg-card shadow-glass",
        !alone && "md:hidden",
      )}>
      <ul className={cn("divide-y divide-border text-body-sm", CLEAR_OF_BAR)}>
        {lines.map((line) => (
          <CardRow key={rowKey(line)} line={line} {...actions} />
        ))}
      </ul>
    </section>
  );
}

/** What an empty month says and links to. */
type EmptyMonthAdvice = { text: string; href: string; label: string };

function EmptyMonth({
  title,
  text,
  href = "/import",
  label = "Go to Import",
}: { title: string; text: string } & Partial<EmptyMonthAdvice>) {
  return (
    <EmptyPanel
      title={title}
      text={text}
      icon={
        <span className="inline-flex size-14 items-center justify-center rounded-full bg-frost-wash text-foreground shadow-hairline">
          <List className="size-6" strokeWidth={1.5} aria-hidden="true" />
        </span>
      }>
      <Button asChild variant="ghost" className={GHOST_PILL}>
        <IntentLink href={href}>{label}</IntentLink>
      </Button>
    </EmptyPanel>
  );
}

function NoResults({
  title,
  text,
  children,
}: {
  title: string;
  text?: string;
  children?: ReactNode;
}) {
  return (
    <section className="flex flex-col items-center gap-3 rounded-2xl bg-card px-6 py-12 text-center shadow-glass">
      <h2 className="text-body font-medium text-ice-highlight">{title}</h2>
      {text && <p className="text-body-sm text-moon-mist">{text}</p>}
      {children}
    </section>
  );
}

/**
 * Memoized, so a keystroke in the search re-renders the rows only once the
 * deferred filters catch up, not on the keystroke itself.
 */
const TransactionList = memo(function TransactionList({
  lines,
  ...actions
}: RowActions & {
  lines: readonly TransactionLine[];
}) {
  const layout = useLayout();
  return (
    <>
      {layout !== "cards" && (
        <TransactionTable lines={lines} alone={layout === "table"} {...actions} />
      )}
      {layout !== "table" && (
        <TransactionCards lines={lines} alone={layout === "cards"} {...actions} />
      )}
    </>
  );
});

export function MonthRows({
  lines,
  empty,
  filters,
  onChange,
  ...actions
}: RowActions & {
  lines: readonly TransactionLine[];
  empty: Exclude<EmptyState, { kind: "month" }> | null;
  filters: TransactionFilters;
  onChange: (filters: TransactionFilters) => void;
}) {
  if (empty === null) return <TransactionList lines={lines} {...actions} />;
  if (empty.kind === "all-hidden") {
    return <NoResults title={empty.title} text={empty.text} />;
  }
  return (
    <NoResults title={empty.title}>
      <Button
        type="button"
        variant="ghost"
        className={GHOST_PILL}
        onClick={() => onChange(clearFilters(filters))}>
        Clear Filters
      </Button>
    </NoResults>
  );
}

function HeaderMonthControl({
  month,
  hrefFor = (to) => transactionsHref(to),
}: {
  month: string;
  hrefFor?: (month: string) => string;
}) {
  return (
    <div className="w-full md:w-auto">
      <MonthControl month={month} hrefFor={hrefFor} />
    </div>
  );
}

/** The month's rows as the list shows them, with a sent edit applied and the filters. */
function useShownRows(
  { lines: stored, categories }: TransactionsScreenData,
  filters: TransactionFilters,
  month: string,
) {
  // A saved edit shows in the list as it's sent, and lasts until the server's
  // rows arrive. A failed save drops it, and the stored row shows again.
  const [shownLines, showEdit] = useOptimistic(
    stored,
    (lines: readonly TransactionLine[], change: RowEditChange) =>
      withRowEdit(lines, change, categories),
  );

  // The controls follow each keystroke at once. The rows follow the deferred
  // filters, which React lets a newer keystroke interrupt, so typing on a phone
  // doesn't wait for a long month's rows.
  const shownFilters = useDeferredValue(filters);
  const view = useMemo(
    () => transactionsView(shownLines, shownFilters, month),
    [shownLines, shownFilters, month],
  );
  return { ...view, showEdit };
}

/** What the screen asks for. Its page says who answers. */
export type TransactionsActions = { rows: RowEditActions; trips: AddToTripActions };

type ReadyProps = {
  month: string;
  screen: TransactionsScreenData;
  trips: AddToTripActions;
  emptyMonth?: EmptyMonthAdvice;
};

function ReadyTransactions({ month, screen, trips, emptyMonth }: ReadyProps) {
  const { filters, setFilters, clearHeld } = useTransactionFilters(month, screen);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [splittingId, setSplittingId] = useState<string | null>(null);
  // A split, or rows added to a trip, leave no other sign once the dialog has closed.
  // It's about one month.
  const { message, show, region } = useNotice<NoticeMessage & { month: string }>();
  const showDone = (text: string) => show({ tone: "done", text, month });
  const { lines, subtitle, empty, showEdit } = useShownRows(screen, filters, month);
  const selection = useRowSelection(month, lines);
  // Looked up each time, so a save that partly lands shows what's now stored.
  // The dialogs read the stored row, never the one being saved.
  const storedLine = (wanted: string | null) =>
    screen.lines.find(({ id }) => id === wanted) ?? null;

  return (
    <PageFrame
      title="Transactions"
      subtitle={subtitle}
      action={
        <HeaderMonthControl month={month} hrefFor={(to) => transactionsHref(to, filters)} />
      }>
      {empty?.kind === "month" ? (
        <EmptyMonth title={empty.title} text={empty.text} {...emptyMonth} />
      ) : (
        <>
          <Notice message={message?.month === month ? message : null} region={region} />
          <TransactionFiltersBar
            filters={filters}
            accounts={screen.accounts}
            categories={screen.categories}
            onChange={setFilters}
          />
          <MonthRows
            lines={lines}
            empty={empty}
            filters={filters}
            onChange={setFilters}
            onEdit={setEditingId}
            onSplit={setSplittingId}
            selectedIds={selection.ids}
            onSelect={selection.select}
          />
          <AddToTrip
            selected={selection.selected}
            actions={trips}
            onClear={selection.clear}
            onAdded={(notice, rows) => {
              selection.forget(rows);
              showDone(notice);
            }}
          />
          <EditRowDialog
            line={storedLine(editingId)}
            categories={screen.categories}
            onClose={() => setEditingId(null)}
            onLeave={() => {
              setEditingId(null);
              clearHeld();
            }}
            onSaved={() => show(null)}
            onSaving={showEdit}
            onSplit={showDone}
          />
          <SplitRowDialog
            line={storedLine(splittingId)}
            categories={screen.categories}
            onClose={() => setSplittingId(null)}
            onDone={(notice) => {
              showDone(notice);
              setSplittingId(null);
            }}
          />
        </>
      )}
    </PageFrame>
  );
}

export function TransactionsScreen({
  month,
  screen,
  actions,
  emptyMonth,
}: {
  month: string;
  screen: TransactionsScreenData | null;
  actions: TransactionsActions;
  /** The demo's own. Without it, an empty month asks for a statement. */
  emptyMonth?: EmptyMonthAdvice;
}) {
  if (screen !== null) {
    return (
      <RowEditActionsProvider actions={actions.rows}>
        <ReadyTransactions
          month={month}
          screen={screen}
          trips={actions.trips}
          emptyMonth={emptyMonth}
        />
      </RowEditActionsProvider>
    );
  }
  return <UnloadedTransactions month={month} />;
}

function UnloadedTransactions({ month }: { month: string }) {
  // With no accounts or categories to check against, the URL's filters carry over
  // to the months either side as they are.
  const carried = carriedTransactionFilters(paramsOf(useSearchParams()));

  return (
    <PageFrame
      title="Transactions"
      subtitle=""
      action={
        <HeaderMonthControl
          month={month}
          hrefFor={(to) => transactionsHref(to, carried)}
        />
      }>
      <Notice
        message={{
          tone: "error",
          text: "This month can't be loaded. Reload the page to try again.",
        }}
      />
    </PageFrame>
  );
}
