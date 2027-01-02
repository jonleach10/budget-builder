import { Fragment } from "react";
import {
  CircleMinus,
  Info,
  Repeat,
  TrendingDown,
  TrendingUp,
  TriangleAlert,
  type LucideIcon,
} from "lucide-react";
import { IntentLink } from "@/components/intent-link";
import { PageFrame } from "@/components/page-frame";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import { ViewSwitcher } from "@/features/budget/ScreenControls";
import { EmptyPanel } from "@/features/budget/ScreenParts";
import type { BudgetView } from "@/features/budget/screenParams";
import { ViewSlots } from "@/features/budget/ViewSlots";
import { cn } from "@/lib/utils";
import type { RecurringPage } from "./loadRecurring";
import type {
  RecurringGroup,
  RecurringLine,
  RecurringSummary,
  RecurringViewData,
} from "./recurringScreenData";

const PATH = "/recurring";
const TITLE = "Recurring";

const LINK =
  "rounded-sm underline underline-offset-2 outline-none hover:text-white focus-visible:ring-2 focus-visible:ring-ring";

type FlagKind = RecurringLine["flags"][number]["kind"];

/** Each has an icon and words, so its color is never all there is to go by. */
const FLAGS: Record<FlagKind, { icon: LucideIcon; text: string; mark: string }> = {
  missed: { icon: TriangleAlert, text: "text-ember-glow", mark: "text-ember-glow" },
  "price-up": { icon: TrendingUp, text: "text-moon-mist", mark: "text-signal-blue" },
  "price-down": { icon: TrendingDown, text: "text-moon-mist", mark: "text-signal-blue" },
  stopped: { icon: CircleMinus, text: "text-muted-foreground", mark: "text-muted-foreground" },
};

function Flags({ flags }: Pick<RecurringLine, "flags">) {
  return flags.map(({ kind, text }) => {
    const { icon: Icon, text: textColor, mark } = FLAGS[kind];
    return (
      <div key={kind} className={cn("mt-1.5 flex items-start gap-1.5 text-caption", textColor)}>
        <Icon className={cn("mt-px size-3.5 shrink-0", mark)} strokeWidth={1.5} aria-hidden="true" />
        <span>{text}</span>
      </div>
    );
  });
}

/** Only the name is the link, as in the app's other tables. */
function ChargeName({ line: { href, title, bankText, next } }: { line: RecurringLine }) {
  return (
    <>
      <IntentLink
        href={href}
        className={cn(
          LINK,
          "inline-flex min-h-11 items-center [overflow-wrap:anywhere] xl:min-h-0",
          next === null ? "text-muted-foreground" : "text-foreground",
        )}>
        {title}
      </IntentLink>
      {bankText !== null && (
        <div className="font-eyebrow text-caption text-muted-foreground [overflow-wrap:anywhere]">
          {bankText}
        </div>
      )}
    </>
  );
}

function Under({ text }: { text: string }) {
  return <div className="text-caption text-muted-foreground">{text}</div>;
}

/** In place of a figure that a stopped charge doesn't have. */
function None({ why }: { why: string }) {
  return (
    <span className="text-muted-foreground" title={why}>
      -
    </span>
  );
}

/** In place of a category, and the way to give it one. */
function ReviewLink() {
  return (
    <IntentLink href="/review" className={cn(LINK, "text-foreground")}>
      Needs Review
    </IntentLink>
  );
}

function CategoryCell({ category }: Pick<RecurringLine, "category">) {
  if (category !== null) return category;
  return (
    <span className="inline-flex items-center gap-1.5">
      <Info className="size-3.5 shrink-0 text-signal-blue" strokeWidth={1.5} aria-hidden="true" />
      <ReviewLink />
    </span>
  );
}

function YearlyCost({ yearly }: Pick<RecurringLine, "yearly">) {
  if (yearly === null) return <None why="A stopped charge isn't in the total." />;
  return (
    <>
      <div>{yearly.amount}</div>
      {yearly.original !== null && <Under text={yearly.original} />}
    </>
  );
}

function TableRow({ line }: { line: RecurringLine }) {
  const { cadence, account, category, last, next, yearly, flags } = line;
  return (
    <tr
      className={cn(
        "border-b border-border align-top last:border-b-0",
        next === null && "text-muted-foreground",
      )}>
      <th scope="row" className="py-3 pr-2 pl-6 text-left font-normal">
        <ChargeName line={line} />
        <Flags flags={flags} />
      </th>
      <td className="px-2 py-3 [overflow-wrap:anywhere]">
        {cadence}
        <Under text={account} />
      </td>
      <td className="px-2 py-3 [overflow-wrap:anywhere]">
        <CategoryCell category={category} />
      </td>
      <td className="px-2 py-3 text-right">
        {last.amount}
        <Under text={last.date} />
      </td>
      <td className="px-2 py-3">
        {next === null ? <None why="A stopped charge has no next date." /> : next.text}
        {next !== null && next.note !== null && <Under text={next.note} />}
      </td>
      <td className="py-3 pr-6 pl-2 text-right">
        <YearlyCost yearly={yearly} />
        {yearly?.notes.map((note) => <Under key={note} text={note} />)}
      </td>
    </tr>
  );
}

const HEADS = [
  ["Charge", "pr-2 pl-6 text-left"],
  ["Repeats", "w-44 px-2 text-left"],
  ["Category", "w-32 px-2 text-left"],
  ["Last Charge", "w-28 px-2 text-right"],
  ["Next Expected", "w-36 px-2 text-left"],
  ["Yearly Cost", "w-40 pr-6 pl-2 text-right"],
] as const;

function GroupHint({ group: { lines, note } }: { group: RecurringGroup }) {
  return (
    <span className="ml-2 font-normal text-muted-foreground">
      {note === null ? lines.length : `${lines.length} · ${note}`}
    </span>
  );
}

/**
 * For windows wide enough for all six columns beside the sidebar. In a narrower one the
 * yearly cost, which the page is about, would start out of view, so that has the cards.
 */
function ChargesTable({ groups }: { groups: readonly RecurringGroup[] }) {
  return (
    <div className="hidden overflow-x-auto xl:block">
      <table className="w-full min-w-[900px] table-fixed text-body-sm tabular-nums">
        <caption className="sr-only">Recurring charges</caption>
        <thead className="border-t border-border bg-background text-caption text-muted-foreground">
          <tr className="border-b border-border">
            {HEADS.map(([head, className]) => (
              <th key={head} scope="col" className={cn("py-2.5 font-medium", className)}>
                {head}
              </th>
            ))}
          </tr>
        </thead>
        {groups.map((group) => (
          <tbody key={group.title} className="border-b border-border last:border-b-0">
            <tr className="bg-frost-wash">
              <th
                scope="rowgroup"
                colSpan={HEADS.length}
                className="px-6 pt-3.5 pb-2 text-left text-caption font-medium text-moon-mist">
                {group.title}
                <GroupHint group={group} />
              </th>
            </tr>
            {group.lines.map((line) => (
              <TableRow key={line.id} line={line} />
            ))}
          </tbody>
        ))}
      </table>
    </div>
  );
}

function ChargeCard({ line }: { line: RecurringLine }) {
  const { cadence, account, category, details, yearly, next, flags } = line;
  return (
    <li className={cn("px-4 py-2 md:px-6", next === null && "text-muted-foreground")}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <ChargeName line={line} />
        </div>
        <div className="shrink-0 pt-3 text-right">
          <YearlyCost yearly={yearly} />
        </div>
      </div>
      <div className="text-caption text-muted-foreground">
        {`${cadence} · ${account} · `}
        {category ?? <ReviewLink />}
      </div>
      <Under text={details} />
      <Flags flags={flags} />
    </li>
  );
}

function ChargeCards({ groups }: { groups: readonly RecurringGroup[] }) {
  return (
    <div className="text-body-sm tabular-nums xl:hidden">
      {groups.map((group) => (
        <Fragment key={group.title}>
          <h3 className="border-y border-border bg-frost-wash px-4 py-2.5 text-caption font-medium text-moon-mist md:px-6">
            {group.title}
            <GroupHint group={group} />
          </h3>
          <ul aria-label={group.title} className="divide-y divide-border">
            {group.lines.map((line) => (
              <ChargeCard key={line.id} line={line} />
            ))}
          </ul>
        </Fragment>
      ))}
    </div>
  );
}

function Summary({
  summary: { charges, isEstimate, total, notes, stats },
}: {
  summary: RecurringSummary;
}) {
  return (
    <section
      aria-label="Recurring summary"
      className="@container rounded-2xl bg-card p-4 shadow-glass md:p-6">
      <div className="flex flex-col gap-4 @2xl:flex-row @2xl:items-center @2xl:justify-between @2xl:gap-8">
        <div className="min-w-0 @2xl:flex-1">
          <p className="font-display text-subheading font-medium text-moon-mist md:text-heading-sm">
            <span className="text-ice-highlight">{charges}</span>
            {isEstimate ? ", about " : ", "}
            <span className="text-ice-highlight">{total}</span> a year.
          </p>
          {notes.length > 0 && (
            <p className="mt-2 max-w-[56ch] text-caption text-muted-foreground">{notes.join(" ")}</p>
          )}
        </div>
        <dl className="grid shrink-0 grid-cols-3 divide-x divide-border rounded-xl bg-frost-wash shadow-hairline">
          {stats.map(({ label, value }) => (
            <div key={label} className="min-w-0 px-2.5 py-2 md:px-3.5 md:py-2.5">
              <dt className="text-caption text-muted-foreground">{label}</dt>
              <dd className="text-body-sm font-medium text-foreground tabular-nums md:text-body">
                {value}
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

function Charges({ groups }: { groups: readonly RecurringGroup[] }) {
  return (
    <section
      aria-labelledby="recurring-charges"
      className="overflow-hidden rounded-2xl bg-card shadow-glass">
      <div className="px-4 pt-4 pb-3 md:px-6 md:pt-5 md:pb-3.5">
        <h2 id="recurring-charges" className="text-body font-medium text-ice-highlight">
          Recurring Charges
        </h2>
        <p className="mt-0.5 text-caption text-muted-foreground">
          Flagged charges come first, then the rest by yearly cost, largest first.
        </p>
      </div>
      <ChargesTable groups={groups} />
      <ChargeCards groups={groups} />
      <p className="border-t border-border px-4 py-3 text-caption text-muted-foreground md:px-6">
        A monthly charge counts its latest amount times 12, or the average of up to 12 charges
        when its amount varies. A yearly charge counts its latest amount. Each name opens its
        account in Transactions, for the month of its last charge.
      </p>
    </section>
  );
}

function NoCharges() {
  return (
    <EmptyPanel
      title="No Recurring Charges Yet"
      text="A monthly charge shows here after its third charge, and a yearly one after its second. Import more statements to find them."
      icon={
        <span className="inline-flex size-14 items-center justify-center rounded-full bg-frost-wash text-foreground shadow-hairline">
          <Repeat className="size-6" strokeWidth={1.5} aria-hidden="true" />
        </span>
      }>
      <Button
        asChild
        variant="ghost"
        className="h-11 bg-frost-wash text-white shadow-hairline hover:bg-accent md:h-9">
        <IntentLink href="/import">Go to Import</IntentLink>
      </Button>
    </EmptyPanel>
  );
}

function RecurringScreen({
  view,
  views,
  screen,
}: RecurringViewData & { views: readonly BudgetView[] }) {
  return (
    <PageFrame
      title={TITLE}
      subtitle="Charges that come every month or every year, found from your imported rows."
      action={
        views.length > 1 && (
          <div className="flex w-full flex-col md:w-auto">
            <ViewSwitcher path={PATH} params={{ month: null, view }} views={views} />
          </div>
        )
      }>
      {screen.status === "empty" ? (
        <NoCharges />
      ) : (
        <>
          <Summary summary={screen.summary} />
          <Charges groups={screen.groups} />
        </>
      )}
    </PageFrame>
  );
}

/** The page in every view the owner has, one shown at a time. */
export function RecurringViews({
  view,
  page: { views, screens },
}: {
  /** The view the address names. */
  view: BudgetView;
  page: RecurringPage;
}) {
  if (screens === null) {
    return (
      <PageFrame title={TITLE} subtitle="">
        <Notice
          message={{
            tone: "error",
            text: "Your recurring charges can't be loaded. Reload the page to try again.",
          }}
        />
      </PageFrame>
    );
  }
  return (
    <ViewSlots
      path={PATH}
      month={null}
      view={view}
      views={views}
      slots={Object.fromEntries(
        screens.map((one) => [one.view, <RecurringScreen key={one.view} {...one} views={views} />]),
      )}
    />
  );
}
