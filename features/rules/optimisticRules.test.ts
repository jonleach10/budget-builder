import { describe, expect, it } from "vitest";
import { addRule, deleteRule, editRule, moveRule, type RuleStore } from "./ruleChanges";
import { withRuleChange, type RuleChange, type ShownRules } from "./optimisticRules";
import { rulesScreen, type RuleItem, type RuleRow } from "./rules";

const CATEGORIES = [
  { id: "c-dining", name: "Dining" },
  { id: "c-gas", name: "Gas" },
];

const ROWS: RuleRow[] = [
  { id: "r1", match_on: "descriptionStartsWith", value: "SAMPLE DELI", position: 0, type: null, category_id: "c-dining" },
  { id: "r2", match_on: "descriptionContains", value: "PAYROLL", position: 1, type: "income", category_id: null },
  { id: "r3", match_on: "ppdId", value: "12345", position: 0, type: "transfer", category_id: null },
  { id: "r4", match_on: "descriptionContains", value: "FUEL", position: 5, type: null, category_id: "c-gas" },
  { id: "r5", match_on: "orderingPartyId", value: "DE99", position: 3, type: "saved", category_id: null },
  // Tied with r1, which ids settle.
  { id: "r0", match_on: "descriptionStartsWith", value: "TIED", position: 0, type: "personal", category_id: null },
];

/** A store that keeps what's written, so the screen after a change can be built again. */
function memoryStore(start: readonly RuleRow[]) {
  let rows = start.map((row) => ({ ...row }));
  let added = 0;
  const store: RuleStore = {
    list: async () => rows.map((row) => ({ ...row })),
    insert: async (rule) => {
      added += 1;
      const id = `stored-${added}`;
      rows.push({ id, ...rule });
      return { id };
    },
    update: async (id, changes) => {
      rows = rows.map((row) => (row.id === id ? { ...row, ...changes } : row));
      return "done";
    },
    remove: async (id) => {
      rows = rows.filter((row) => row.id !== id);
      return "done";
    },
  };
  return { store, rows: () => rows };
}

async function storedScreen(change: RuleChange): Promise<ShownRules> {
  const { store, rows } = memoryStore(ROWS);
  switch (change.kind) {
    case "move":
      await moveRule(store, change.id, change.direction);
      break;
    case "add":
      await addRule(store, change.form);
      break;
    case "edit":
      await editRule(store, change.id, change.form);
      break;
    case "delete":
      await deleteRule(store, change.id);
      break;
  }
  return rulesScreen(rows(), CATEGORIES);
}

/** What a row shows, without the ID a new rule only gets from the server. */
const shown = ({ idRules, textRules }: ShownRules) => {
  const view = ({ value, matchLabel, typeLabel, category, form }: RuleItem) => ({
    value,
    matchLabel,
    typeLabel,
    category,
    form,
  });
  return { idRules: idRules.map(view), textRules: textRules.map(view) };
};

const START = rulesScreen(ROWS, CATEGORIES);

const FORMS = {
  text: { matchOn: "descriptionContains", value: "  CORNER MARKET ", type: "spending", categoryId: "c-dining" },
  id: { matchOn: "ppdId", value: "98 76 5", type: "income", categoryId: "" },
  noCategory: { matchOn: "descriptionStartsWith", value: "SHOP", type: "spending", categoryId: "" },
  blank: { matchOn: "descriptionContains", value: "   ", type: "spending", categoryId: "" },
  badMatch: { matchOn: "amount", value: "12", type: "income", categoryId: "" },
};

const CHANGES: RuleChange[] = [
  { kind: "move", id: "r1", direction: "down" },
  { kind: "move", id: "r1", direction: "up" },
  { kind: "move", id: "r0", direction: "up" },
  { kind: "move", id: "r4", direction: "up" },
  { kind: "move", id: "r4", direction: "down" },
  { kind: "move", id: "r5", direction: "up" },
  { kind: "move", id: "missing", direction: "up" },
  { kind: "add", form: FORMS.text },
  { kind: "add", form: FORMS.id },
  { kind: "add", form: FORMS.noCategory },
  { kind: "add", form: FORMS.blank },
  { kind: "add", form: FORMS.badMatch },
  { kind: "edit", id: "r2", form: FORMS.text },
  { kind: "edit", id: "r2", form: FORMS.id },
  { kind: "edit", id: "r3", form: FORMS.text },
  { kind: "edit", id: "r3", form: FORMS.id },
  { kind: "edit", id: "r2", form: FORMS.blank },
  { kind: "edit", id: "missing", form: FORMS.text },
  { kind: "delete", id: "r4" },
  { kind: "delete", id: "r3" },
];

describe("withRuleChange", () => {
  for (const change of CHANGES) {
    it(`shows what the server stores: ${JSON.stringify(change)}`, async () => {
      expect(shown(withRuleChange(START, change))).toEqual(
        shown(await storedScreen(change)),
      );
    });
  }

  it("marks an added rule as pending, so its buttons wait", () => {
    const after = withRuleChange(START, { kind: "add", form: FORMS.text });

    expect(after.textRules.at(-1)).toMatchObject({
      value: "CORNER MARKET",
      category: "Dining",
      pending: true,
    });
    expect(after.textRules.filter((rule) => rule.pending)).toHaveLength(1);
    expect(after.idRules).toEqual(START.idRules);
  });

  it("gives two pending rules different keys", () => {
    const once = withRuleChange(START, { kind: "add", form: FORMS.text });
    const twice = withRuleChange(once, { kind: "add", form: FORMS.noCategory });
    const ids = twice.textRules.filter((rule) => rule.pending).map(({ id }) => id);

    expect(new Set(ids).size).toBe(2);
  });

  it("never changes the data it was given, so dropping the result rolls it back", () => {
    const copy = structuredClone(START);

    for (const change of CHANGES) withRuleChange(START, change);

    expect(START).toEqual(copy);
  });
});
