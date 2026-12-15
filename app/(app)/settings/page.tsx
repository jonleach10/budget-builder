import { requireSession } from "@/features/auth/requireSession";
import { loadSettingsScreen } from "@/features/settings/loadSettingsScreen";
import { SettingsScreen } from "@/features/settings/SettingsScreen";

export default async function SettingsPage() {
  await requireSession();

  const { categories, countries } = await loadSettingsScreen();
  return <SettingsScreen categories={categories} countries={countries} />;
}
