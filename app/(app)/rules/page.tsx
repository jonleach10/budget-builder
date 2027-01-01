import type { Metadata } from "next";
import { requireSession, serverClient } from "@/features/auth/requireSession";
import { currentMonth } from "@/features/budget/months";
import {
  addRuleAction,
  deleteRuleAction,
  editRuleAction,
  moveRuleAction,
} from "@/features/rules/actions";
import { RulesScreen } from "@/features/rules/RulesScreen";
import { loadRulesScreen } from "@/features/rules/loadRulesScreen";
import { currentCountries } from "@/features/settings/currentCountries";

export const metadata: Metadata = { title: "Rules" };

export default async function RulesPage() {
  await requireSession();

  const data = await loadRulesScreen(
    await serverClient(),
    currentMonth(new Date()),
    // Read alongside the rules, not before them.
    currentCountries(),
  );
  return (
    <RulesScreen
      data={data}
      actions={{
        addRule: addRuleAction,
        editRule: editRuleAction,
        moveRule: moveRuleAction,
        deleteRule: deleteRuleAction,
      }}
    />
  );
}
