import type { Direction } from "@/lib/ordering";
import {
  isIdRule,
  ruleFromForm,
  ruleItem,
  validateRule,
  type RuleForm,
  type RuleItem,
  type RulesScreenData,
} from "./rules";

/** A change the owner just made, shown before the server answers. */
export type RuleChange =
  | { kind: "move"; id: string; direction: Direction }
  | { kind: "add"; form: RuleForm }
  | { kind: "edit"; id: string; form: RuleForm }
  | { kind: "delete"; id: string };

/**
 * A rule as the list shows it. `pending` marks one still being added: it has
 * no stored ID yet, so its buttons wait for the server.
 */
export type ShownRule = RuleItem & { pending?: true };

export type ShownRules = Omit<RulesScreenData, "idRules" | "textRules"> & {
  idRules: ShownRule[];
  textRules: ShownRule[];
};

type Group = "idRules" | "textRules";

/** The item the form would store and its group, or null if the server would refuse it. */
function itemFrom(
  id: string,
  form: RuleForm,
  categories: RulesScreenData["categories"],
): { item: RuleItem; group: Group } | null {
  const check = validateRule(ruleFromForm(form));
  if (!check.ok) return null;
  return {
    item: ruleItem({ id, position: 0, ...check.rule }, categories),
    group: isIdRule(check.rule) ? "idRules" : "textRules",
  };
}

/** Swaps a rule with its neighbour, which is what renumbering the group does. */
function moved(rules: readonly ShownRule[], id: string, direction: Direction) {
  const from = rules.findIndex((rule) => rule.id === id);
  const to = direction === "up" ? from - 1 : from + 1;
  if (from === -1 || to < 0 || to >= rules.length) return [...rules];
  const next = [...rules];
  [next[from], next[to]] = [next[to], next[from]];
  return next;
}

/**
 * The lists as they will be once the change is stored, worked out the way
 * ruleChanges stores it: a new rule goes last in its group, an edit keeps its
 * place unless its match moves it to the other group, where it goes last. A
 * change the server would refuse leaves the lists as they are. The data given
 * is never changed, so dropping the result is the whole undo.
 */
export function withRuleChange(data: ShownRules, change: RuleChange): ShownRules {
  const { idRules, textRules, categories } = data;
  const lists: Record<Group, ShownRule[]> = {
    idRules: [...idRules],
    textRules: [...textRules],
  };

  switch (change.kind) {
    case "move":
      for (const group of ["idRules", "textRules"] as const) {
        lists[group] = moved(lists[group], change.id, change.direction);
      }
      break;
    case "delete":
      for (const group of ["idRules", "textRules"] as const) {
        lists[group] = lists[group].filter((rule) => rule.id !== change.id);
      }
      break;
    case "add": {
      const id = `pending:${lists.idRules.length + lists.textRules.length}`;
      const made = itemFrom(id, change.form, categories);
      if (made === null) break;
      lists[made.group].push({ ...made.item, pending: true });
      break;
    }
    case "edit": {
      const made = itemFrom(change.id, change.form, categories);
      const from = (["idRules", "textRules"] as const).find((group) =>
        lists[group].some((rule) => rule.id === change.id),
      );
      if (made === null || from === undefined) break;
      const { item, group: target } = made;
      lists[from] =
        from === target
          ? lists[from].map((rule) => (rule.id === change.id ? item : rule))
          : lists[from].filter((rule) => rule.id !== change.id);
      if (from !== target) lists[target].push(item);
      break;
    }
  }
  return { ...data, ...lists };
}
