import type { ReactNode } from "react";
import { Check, TriangleAlert, Upload } from "lucide-react";
import { IntentLink } from "@/components/intent-link";
import { PageFrame } from "@/components/page-frame";
import { Notice } from "@/components/ui/notice";
import type { SavingsTile } from "@/features/savings/savingsTile";
import { cn } from "@/lib/utils";
import type {
  OverviewScreenData,
  ReadyOverview,
} from "./overviewScreenData";
import { ScreenControls } from "./ScreenControls";
import { EmptyPanel, InfoNotice, Meter, NoRatePanel, RemainingAmount } from "./ScreenParts";
import type { BudgetView, ScreenParams } from "./screenParams";
import { SinceLastMonthCard } from "./SinceLastMonthCard";
import { TrendCard } from "./TrendCard";

function Figure({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div>
      <div className="text-caption font-medium text-muted-foreground">
        {label}
      </div>
      <div className="mt-1.5 text-subheading font-medium text-moon-mist">
        {value}
      </div>
    </div>
  );
}

function Tile({
  label,
  value,
  hint,
  children,
}: {
  label: string;
  value: ReactNode;
  hint?: string;
  children?: ReactNode;
}) {
  return (
    <div className="rounded-2xl bg-card p-4 shadow-glass md:p-6">
      <Figure label={label} value={value} />
      {hint && (
        <div className="mt-1 text-caption text-muted-foreground">{hint}</div>
      )}
      {children}
    </div>
  );
}

function SavingsBalance({ savings }: { savings: SavingsTile }) {
  const { value, hasBalance, hint, enterHref } = savings;
  return (
    <Tile
      label="Savings Balance"
      value={hasBalance ? value : <span className="text-muted-foreground">{value}</span>}
      hint={hint ?? undefined}>
      {enterHref !== null && (
        <div className="mt-1 text-caption">
          <IntentLink
            href={enterHref}
            className="inline-flex min-h-11 items-center rounded-sm text-foreground underline underline-offset-2 outline-none hover:text-white focus-visible:ring-2 focus-visible:ring-ring md:min-h-0">
            Enter a balance in Settings
          </IntentLink>
        </div>
      )}
    </Tile>
  );
}

function BudgetStatus({ screen }: { screen: ReadyOverview }) {
  if (screen.budgetStatus === null) return null;

  const Icon = screen.over ? TriangleAlert : Check;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 text-body-sm",
        screen.over ? "text-ember-glow" : "text-deep-teal",
      )}>
      <Icon className="size-4 shrink-0" strokeWidth={1.5} aria-hidden="true" />
      {screen.budgetStatus}
    </span>
  );
}

function MonthSummary({ screen }: { screen: ReadyOverview }) {
  return (
    <section aria-label="Month summary" className="@container grid gap-4">
      {/* Three across where the card is wide enough for a long amount. The sidebar takes some of the window. */}
      <div className="grid grid-cols-2 gap-x-3 gap-y-3 rounded-2xl bg-card p-4 shadow-glass @3xl:grid-cols-3 @3xl:gap-x-6 @3xl:gap-y-5 md:p-6">
        <div className="order-3 @3xl:order-1">
          <Figure label="Budgeted" value={screen.budgeted} />
        </div>
        <div className="order-3 @3xl:order-2">
          <Figure label="Spent" value={screen.spent} />
        </div>
        <div className="order-1 col-span-2 @3xl:order-3 @3xl:col-span-1">
          <div className="text-caption font-medium text-muted-foreground">
            Remaining
          </div>
          <div className="mt-1.5 text-[32px] leading-[1.1] font-medium text-ice-highlight">
            <RemainingAmount text={screen.remaining} over={screen.over} />
          </div>
        </div>
        <div className="order-2 col-span-2 flex flex-col gap-2 @3xl:order-4 @3xl:col-span-3">
          <Meter
            percent={screen.used.percent}
            label={screen.used.label}
            over={screen.over}
          />
          <div className="flex items-center justify-between gap-3">
            <span className="text-caption text-muted-foreground">
              {screen.used.label}
            </span>
            <BudgetStatus screen={screen} />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 md:gap-4 lg:grid-cols-4">
        <Tile
          label="Income"
          value={screen.income}
          hint={screen.incomeHint ?? undefined}
        />
        <Tile
          label="Net Saved"
          value={screen.netSaved}
          hint="Income less spending"
        />
        <Tile
          label="Money Saved"
          value={screen.moneySaved}
          hint="Brokerage plus the change in savings accounts">
          {screen.moneySavedNote !== null && (
            <div className="mt-1 text-caption text-muted-foreground [overflow-wrap:anywhere]">
              {screen.moneySavedNote}
            </div>
          )}
        </Tile>
        <SavingsBalance savings={screen.savings} />
      </div>
    </section>
  );
}

function OverviewBody({ screen }: { screen: OverviewScreenData | null }) {
  if (screen === null) {
    return (
      <Notice
        message={{
          tone: "error",
          text: "This month can't be loaded. Reload the page to try again.",
        }}
      />
    );
  }

  switch (screen.status) {
    case "no-rate":
      return <NoRatePanel message={screen.message} />;
    case "empty":
      return (
        <EmptyPanel
          title={screen.title}
          text={screen.text}
          icon={
            <span className="inline-flex size-14 items-center justify-center rounded-full bg-frost-wash text-foreground shadow-hairline">
              <Upload className="size-6" strokeWidth={1.5} aria-hidden="true" />
            </span>
          }
        />
      );
    case "ready":
      return (
        <>
          <InfoNotice text={screen.review} href={screen.reviewHref} />
          <MonthSummary screen={screen} />
          {screen.sinceLastMonth !== null && (
            <SinceLastMonthCard card={screen.sinceLastMonth} />
          )}
          <TrendCard layout={screen.trend} savings={screen.savingsTrend} />
        </>
      );
  }
}

export function OverviewScreen({
  params,
  views,
  screen,
}: {
  params: ScreenParams;
  /** The views the owner's countries have, which the switcher offers. */
  views: readonly BudgetView[];
  screen: OverviewScreenData | null;
}) {
  return (
    <PageFrame
      title="Overview"
      subtitle={screen?.subtitle ?? ""}
      action={<ScreenControls path="/" params={params} views={views} />}>
      <OverviewBody screen={screen} />
    </PageFrame>
  );
}
