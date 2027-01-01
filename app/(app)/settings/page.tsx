import type { Metadata } from "next";
import { requireSession } from "@/features/auth/requireSession";
import {
  correctBalanceAction,
  deleteBalanceAction,
  enterBalanceAction,
} from "@/features/savings/actions";
import {
  addCategoryAction,
  deleteCategoryAction,
  moveCategoryAction,
  renameCategoryAction,
} from "@/features/settings/actions";
import { chooseCountriesAction } from "@/features/settings/countriesActions";
import { loadSettingsScreen } from "@/features/settings/loadSettingsScreen";
import { SettingsScreen } from "@/features/settings/SettingsScreen";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  await requireSession();

  const today = new Date().toISOString().slice(0, 10);
  const { categories, savings, countries } = await loadSettingsScreen(today);
  return (
    <SettingsScreen
      categories={categories}
      savings={savings}
      countries={countries}
      actions={{
        addCategory: addCategoryAction,
        moveCategory: moveCategoryAction,
        renameCategory: renameCategoryAction,
        deleteCategory: deleteCategoryAction,
        chooseCountries: chooseCountriesAction,
        balances: {
          enter: enterBalanceAction,
          correct: correctBalanceAction,
          remove: deleteBalanceAction,
        },
      }}
    />
  );
}
