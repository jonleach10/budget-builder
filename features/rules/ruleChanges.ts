import type { ActionResult, WriteResult } from "@/lib/actionResult";
import { isDirection, moveWithin, nextPosition } from "@/lib/ordering";
import {
  isIdRule,
  ruleFromForm,
  sameRule,
  validateRule,
  type RuleForm,
  type RuleRow,
  type ValidRule,
} from "./rules";

type PlacedRule = ValidRule & { position: number };

/** The part of the rules table this needs, so tests can pass a fake. */
export type RuleStore = {
  /** Null means the read failed, which is different from having no rules. */
  list(): Promise<readonly RuleRow[] | null>;
  /** Gives the new rule's ID, or null if it wasn't stored. */
  insert(rule: PlacedRule): Promise<{ id: string } | null>;
  update(id: string, changes: Partial<PlacedRule>): Promise<WriteResult>;
  remove(id: string): Promise<WriteResult>;
};

const OK: ActionResult = { ok: true };
const NOT_SAVED: ActionResult & { ok: false } = {
  ok: false,
  message: "The rule wasn't saved. Try again.",
};
const NOT_DELETED: ActionResult = {
  ok: false,
  message: "The rule wasn't deleted. Try again.",
};
const GONE: ActionResult = {
  ok: false,
  message: "This rule no longer exists. Reload the page to see the current list.",
};

function outcome(write: WriteResult, failed: ActionResult): ActionResult {
  if (write === "done") return OK;
  return write === "missing" ? GONE : failed;
}

function groupOf(rows: readonly RuleRow[], rule: Pick<RuleRow, "match_on">) {
  return rows.filter((row) => isIdRule(row) === isIdRule(rule));
}

/** A new rule goes last in its group, so every rule there is tried before it. */
export function positionFor(
  rows: readonly RuleRow[],
  rule: Pick<RuleRow, "match_on">,
): number {
  return nextPosition(groupOf(rows, rule));
}

export type AddRuleResult =
  | { ok: true; id: string }
  | { ok: false; message: string };

export const RULE_EXISTS = "This rule already exists, so it wasn't added again.";

/**
 * Refuses a rule already stored, so one saved again after its reply was lost
 * isn't added twice. Two saves running at the same moment can both pass.
 */
export async function addRule(
  store: RuleStore,
  form: RuleForm,
): Promise<AddRuleResult> {
  const check = validateRule(ruleFromForm(form));
  if (!check.ok) return check;

  const rows = await store.list();
  if (rows === null) return NOT_SAVED;
  if (rows.some((row) => sameRule(row, check.rule))) {
    return { ok: false, message: RULE_EXISTS };
  }

  const position = positionFor(rows, check.rule);
  const inserted = await store.insert({ ...check.rule, position });
  return inserted === null ? NOT_SAVED : { ok: true, id: inserted.id };
}

/** A rule keeps its place, unless its new match puts it in the other group. */
export async function editRule(
  store: RuleStore,
  id: string,
  form: RuleForm,
): Promise<ActionResult> {
  const check = validateRule(ruleFromForm(form));
  if (!check.ok) return check;

  const rows = await store.list();
  if (rows === null) return NOT_SAVED;

  const current = rows.find((row) => row.id === id);
  if (current === undefined) return GONE;

  const changes: Partial<PlacedRule> =
    isIdRule(current) === isIdRule(check.rule)
      ? check.rule
      : { ...check.rule, position: nextPosition(groupOf(rows, check.rule)) };

  return outcome(await store.update(id, changes), NOT_SAVED);
}

export async function deleteRule(
  store: RuleStore,
  id: string,
): Promise<ActionResult> {
  return outcome(await store.remove(id), NOT_DELETED);
}

/** Each group keeps its own order, so positions only matter within a group. */
export async function moveRule(
  store: RuleStore,
  id: string,
  direction: string,
): Promise<ActionResult> {
  if (!isDirection(direction)) return NOT_SAVED;

  const rows = await store.list();
  if (rows === null) return NOT_SAVED;

  const rule = rows.find((row) => row.id === id);
  if (rule === undefined) return GONE;

  // Each write sets a whole position, so none depends on another and they go
  // together. A failure leaves a tie at worst, which ids settle until the next
  // move numbers the group again. The first failure in list order is the one named.
  const writes = await Promise.all(
    moveWithin(groupOf(rows, rule), id, direction).map(({ id: rowId, position }) =>
      store.update(rowId, { position }),
    ),
  );
  const failed = writes.find((write) => write !== "done");
  return failed === undefined ? OK : outcome(failed, NOT_SAVED);
}
