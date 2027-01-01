import { serverClient } from "@/features/auth/requireSession";
import { reportFrom } from "@/features/monitoring/report";
import type { DataSource } from "@/lib/dataSource";
import type { BudgetScreenData } from "./budgetScreenData";
import type { OverviewScreenData } from "./overviewScreenData";
import {
  readBudgetViews,
  readOverviewViews,
  type CountriesRead,
  type ViewScreens,
} from "./readScreens";

const BUDGET: DataSource = { connect: serverClient, report: reportFrom("/budget") };
const OVERVIEW: DataSource = { connect: serverClient, report: reportFrom("/") };

/** Budget for its page, read as the logged-in user. */
export function loadBudgetViews(
  month: string,
  countriesRead: CountriesRead = null,
): Promise<ViewScreens<BudgetScreenData>> {
  return readBudgetViews(BUDGET, month, countriesRead);
}

/** Overview for its page, read as the logged-in user. */
export function loadOverviewViews(
  month: string,
  current: string,
  countriesRead: CountriesRead = null,
): Promise<ViewScreens<OverviewScreenData>> {
  return readOverviewViews(OVERVIEW, month, current, countriesRead);
}
