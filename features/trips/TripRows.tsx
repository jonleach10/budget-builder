import { Link as ChainLink } from "lucide-react";
import { OutlineButton } from "@/components/ui/action-buttons";
import { Badge } from "@/components/ui/badge";
import { AmountWithOriginal } from "@/features/budget/ScreenParts";
import { cn } from "@/lib/utils";
import type { TripPageMonth, TripPageRow } from "./tripPage";

type RowsProps = {
  /** Newest first. */
  months: readonly TripPageMonth[];
  total: string;
  /** Opens Edit Row on a bank row. */
  onEdit: (rowId: string) => void;
};

/** The row's name, why it isn't counted, and each time it was paid back. */
function RowText({ row: { title, bankText, status, paidBack } }: { row: TripPageRow }) {
  return (
    <div className="min-w-0 [overflow-wrap:anywhere]">
      <div>{title}</div>
      {bankText !== null && (
        <div className="text-caption text-muted-foreground">{bankText}</div>
      )}
      {status !== null && (
        <Badge quiet className="mt-1">
          {status}
        </Badge>
      )}
      {paidBack.map((note, index) => (
        <div key={index} className="flex items-center gap-1.5 text-caption text-moon-mist">
          <ChainLink
            className="size-3 shrink-0 text-signal-blue"
            strokeWidth={1.5}
            aria-hidden="true"
          />
          {note}
        </div>
      ))}
    </div>
  );
}

function Counted({ row: { counted } }: { row: TripPageRow }) {
  return counted ?? <span className="text-muted-foreground">-</span>;
}

const NO_CATEGORY = "No Trip Category";

function EditButton({ row, onEdit }: { row: TripPageRow } & Pick<RowsProps, "onEdit">) {
  return (
    <OutlineButton
      aria-label={`Edit ${row.title}`}
      className="md:h-8 md:px-3"
      onClick={() => onEdit(row.rowId)}>
      Edit
    </OutlineButton>
  );
}

function MonthBody({ month, onEdit }: { month: TripPageMonth } & Pick<RowsProps, "onEdit">) {
  return (
    <tbody>
      <tr className="bg-frost-wash text-caption">
        <th
          scope="rowgroup"
          colSpan={4}
          className="py-2 pr-2 pl-6 text-left font-medium text-moon-mist">
          {month.name}
          <span className="ml-2 font-normal text-muted-foreground">{month.rows}</span>
        </th>
        <td
          colSpan={2}
          className="px-2 py-2 text-right font-medium text-moon-mist tabular-nums">
          {`${month.counted} counted`}
        </td>
        <td />
      </tr>
      {month.lines.map((row) => (
        <tr
          key={row.id}
          className={cn(
            "border-b border-border align-top",
            row.status !== null && "text-muted-foreground",
          )}>
          <td className="py-2.5 pr-2 pl-6 text-muted-foreground">{row.date}</td>
          <td className="px-2 py-2.5">
            <RowText row={row} />
          </td>
          <td className="px-2 py-2.5 text-moon-mist [overflow-wrap:anywhere]">{row.account}</td>
          <td className="px-2 py-2.5 [overflow-wrap:anywhere]">
            {row.tripCategory ?? <span className="text-muted-foreground">{NO_CATEGORY}</span>}
          </td>
          <td className="px-2 py-2.5 text-right">
            <AmountWithOriginal line={row} />
          </td>
          <td className="px-2 py-2.5 text-right tabular-nums">
            <Counted row={row} />
          </td>
          <td className="py-1.5 pr-6 pl-2 text-right">
            <EditButton row={row} onEdit={onEdit} />
          </td>
        </tr>
      ))}
    </tbody>
  );
}

function RowsTable({ months, total, onEdit }: RowsProps) {
  const head = "px-2 py-2.5 font-medium";
  return (
    <div className="hidden overflow-x-auto md:block">
      <table className="w-full min-w-[840px] table-fixed text-body-sm">
        <caption className="sr-only">The trip&apos;s rows by month, newest first</caption>
        <thead className="border-t border-border bg-background text-left text-caption text-muted-foreground">
          <tr className="border-b border-border">
            <th scope="col" className="w-[88px] py-2.5 pr-2 pl-6 font-medium">
              Date
            </th>
            <th scope="col" className={head}>
              Description
            </th>
            <th scope="col" className={cn(head, "w-32")}>
              Account
            </th>
            <th scope="col" className={cn(head, "w-36")}>
              Trip Category
            </th>
            <th scope="col" className={cn(head, "w-28 text-right")}>
              Amount
            </th>
            <th scope="col" className={cn(head, "w-28 text-right")}>
              Counted
            </th>
            <th scope="col" className="w-24 py-2.5 pr-6 pl-2 text-right font-medium">
              Actions
            </th>
          </tr>
        </thead>
        {months.map((month) => (
          <MonthBody key={month.month} month={month} onEdit={onEdit} />
        ))}
        <tfoot className="bg-frost-wash font-medium text-ice-highlight">
          <tr>
            <th scope="row" colSpan={5} className="py-3 pr-2 pl-6 text-left font-medium">
              Trip Total
            </th>
            <td className="px-2 py-3 text-right tabular-nums">{total}</td>
            <td />
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

function RowCards({ months, total, onEdit }: RowsProps) {
  return (
    <div className="text-body-sm md:hidden">
      {months.map((month) => (
        <section key={month.month} aria-label={month.name}>
          <h3 className="flex justify-between gap-3 border-t border-border bg-frost-wash px-4 py-2 text-caption font-medium text-moon-mist">
            <span>{`${month.name} · ${month.rows}`}</span>
            <span className="shrink-0 tabular-nums">{`${month.counted} counted`}</span>
          </h3>
          <ul className="divide-y divide-border border-t border-border">
            {month.lines.map((row) => (
              <li
                key={row.id}
                className={cn(
                  "flex flex-col gap-2 px-4 py-3",
                  row.status !== null && "text-muted-foreground",
                )}>
                <div className="flex items-start justify-between gap-3">
                  <RowText row={row} />
                  <div className="shrink-0 text-right tabular-nums">
                    <Counted row={row} />
                    <div className="text-caption text-muted-foreground">counted</div>
                  </div>
                </div>
                <div className="flex items-center justify-between gap-3 text-caption text-muted-foreground">
                  <div className="min-w-0 [overflow-wrap:anywhere]">
                    <div>{`${row.date} · ${row.account}`}</div>
                    <div>{row.tripCategory ?? NO_CATEGORY}</div>
                    <div className="tabular-nums">
                      {row.original === null ? row.amount : `${row.amount} · ${row.original}`}
                    </div>
                  </div>
                  <EditButton row={row} onEdit={onEdit} />
                </div>
              </li>
            ))}
          </ul>
        </section>
      ))}
      <div className="flex justify-between gap-3 border-t border-border bg-frost-wash px-4 py-3 font-medium text-ice-highlight">
        <span>Trip Total</span>
        <span className="tabular-nums">{total}</span>
      </div>
    </div>
  );
}

/** The trip's rows under the month each one posted in, whenever its money came back. */
export function TripRows(props: RowsProps) {
  return (
    <section
      aria-label="Rows by month"
      className="overflow-hidden rounded-2xl bg-card shadow-glass">
      <div className="px-4 py-4 md:px-6 md:py-5">
        <h2 className="text-body font-medium text-ice-highlight">Rows by Month</h2>
        <p className="mt-0.5 text-caption text-muted-foreground">
          Newest first. Counted is what the trip adds up.
        </p>
      </div>
      <RowsTable {...props} />
      <RowCards {...props} />
    </section>
  );
}
