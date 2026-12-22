import type { Metadata } from "next";
import { requireSession, serverClient } from "@/features/auth/requireSession";
import { currentMonth } from "@/features/budget/months";
import { RulesScreen } from "@/features/rules/RulesScreen";
import { loadRulesScreen } from "@/features/rules/ruleStore";

export const metadata: Metadata = { title: "Rules" };

export default async function RulesPage() {
  await requireSession();

  const data = await loadRulesScreen(
    await serverClient(),
    currentMonth(new Date()),
  );
  return <RulesScreen data={data} />;
}
