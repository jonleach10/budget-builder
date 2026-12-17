import {
  checkAccountFields,
  checkName,
  type AccountRow,
  type NewAccountInput,
} from "./accountChanges";
import type { AccountPicker } from "./accountScreenData";

/** An account on the setup list; `pending` until the server has added it. */
export type ShownAccount = AccountRow & { pending?: true };

function byName(
  a: { name: string; id: string },
  b: { name: string; id: string },
): number {
  return a.name.localeCompare(b.name) || a.id.localeCompare(b.id);
}

/**
 * The list as the server will have it once Add Account is saved: the new
 * account in its place by name, marked pending. A form the server would refuse
 * changes nothing, so its error shows against the list as it was.
 */
export function withAddedAccount(
  accounts: readonly ShownAccount[],
  input: NewAccountInput,
): readonly ShownAccount[] {
  const check = checkAccountFields(input, accounts);
  if (!check.ok) return accounts;

  const { format, last_four } = check.value;
  const added: ShownAccount = {
    id: `pending:${format}:${last_four}`,
    ...check.value,
    pending: true,
  };
  return [...accounts, added].sort(byName);
}

export type AccountRename = { id: string; name: string };

/** The picker as the server will have it once Rename Account is saved. */
export function withRenamedAccount(
  picker: AccountPicker,
  { id, name }: AccountRename,
): AccountPicker {
  const check = checkName(name);
  const option = picker.options.find((each) => each.id === id);
  if (!check.ok || option === undefined) return picker;

  // The label is the name, then " · Ending 1234".
  const rest = option.label.slice(option.name.length);
  return {
    ...picker,
    options: picker.options
      .map((each) =>
        each.id === id
          ? { ...each, name: check.value, label: `${check.value}${rest}` }
          : each,
      )
      .sort(byName),
  };
}
