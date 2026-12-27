import type { Metadata } from "next";
import { requireSession } from "@/features/auth/requireSession";
import { loadSettingsScreen } from "@/features/settings/loadSettingsScreen";
import { SettingsScreen } from "@/features/settings/SettingsScreen";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  await requireSession();

  const today = new Date().toISOString().slice(0, 10);
  const { categories, savings, countries } = await loadSettingsScreen(today);
  return <SettingsScreen categories={categories} savings={savings} countries={countries} />;
}
