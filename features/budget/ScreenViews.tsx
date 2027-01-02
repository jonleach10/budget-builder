import { BudgetScreen, type BudgetActions } from "./BudgetScreen";
import type { ViewScreens } from "./readScreens";
import type { BudgetScreenData } from "./budgetScreenData";
import { OverviewScreen } from "./OverviewScreen";
import type { OverviewScreenData } from "./overviewScreenData";
import type { BudgetView } from "./screenParams";
import { ViewSlots } from "./ViewSlots";

type ViewsProps<Screen> = ViewScreens<Screen> & {
  month: string;
  /** The view the address names. */
  view: BudgetView;
};

/**
 * Overview in every view the owner has, one shown at a time. The views share a
 * key, so a switch keeps what's open, such as the trend's table, as it did when
 * each view was its own page.
 */
export function OverviewViews({
  month,
  view,
  views,
  screens,
}: ViewsProps<OverviewScreenData>) {
  return (
    <ViewSlots
      path="/"
      month={month}
      view={view}
      views={views}
      slots={Object.fromEntries(
        views.map((option) => [
          option,
          <OverviewScreen
            key="overview"
            params={{ month, view: option }}
            views={views}
            screen={screens[option] ?? null}
          />,
        ]),
      )}
    />
  );
}

/**
 * Budget in every view the owner has, one shown at a time. Each view and month
 * starts fresh, as it did when each was its own page, so amounts typed in one
 * view aren't carried into another. They wait in `unsavedAmounts` for their own.
 */
export function BudgetViews({
  month,
  view,
  views,
  screens,
  actions,
}: ViewsProps<BudgetScreenData> & { actions: BudgetActions }) {
  return (
    <ViewSlots
      path="/budget"
      month={month}
      view={view}
      views={views}
      slots={Object.fromEntries(
        views.map((option) => [
          option,
          <BudgetScreen
            key={`${month}:${option}`}
            params={{ month, view: option }}
            views={views}
            screen={screens[option] ?? null}
            actions={actions}
          />,
        ]),
      )}
    />
  );
}
