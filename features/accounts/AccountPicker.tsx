"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import type { PrefetchKind } from "next/dist/client/components/router-reducer/router-reducer-types";
import { NativeSelect } from "@/components/ui/native-select";
import { choiceHref, type AccountChoice } from "./accountChoice";
import { useAccountChoice } from "./AccountChoices";
import type { AccountPicker as PickerData } from "./accountScreenData";
import { rememberedAccount } from "./rememberedAccount";

/** The router's word for fetching a page's data ahead, as well as its shell. */
const WHOLE_PAGE = "full" as PrefetchKind;

/** The pages the picker can open: every other account, for the period chosen. */
export function otherAccountHrefs(
  { options }: Pick<PickerData, "options">,
  choice: AccountChoice,
): string[] {
  return options
    .filter(({ id }) => id !== choice.accountId)
    .map(({ id }) => choiceHref({ ...choice, accountId: id }));
}

/**
 * A native select, as on Transactions. Choosing an account opens its page for the
 * same period. Once its page shows, the account is remembered, by its ID only, for
 * the next visit: in the last-account cookie, where links to Accounts on every
 * screen find it.
 * Once the owner reaches for the select, every other account's page is fetched
 * ahead, so the one they choose opens at once.
 */
export function AccountPicker({ picker }: { picker: PickerData }) {
  const router = useRouter();
  const { choice, open } = useAccountChoice();
  const fetchedAhead = useRef<string | null>(null);

  useEffect(() => {
    rememberedAccount.remember(picker.selected);
  }, [picker.selected]);

  const fetchAhead = () => {
    const hrefs = otherAccountHrefs(picker, choice);
    const key = hrefs.join(" ");
    if (fetchedAhead.current === key) return;
    fetchedAhead.current = key;
    for (const href of hrefs) router.prefetch(href, { kind: WHOLE_PAGE });
  };

  return (
    <label className="flex w-full flex-col gap-1.5 md:w-[300px]">
      <span className="text-caption font-medium text-moon-mist">Account</span>
      <NativeSelect
        aria-label="Account"
        value={choice.accountId}
        onFocus={fetchAhead}
        onPointerDown={fetchAhead}
        onChange={(event) => open({ ...choice, accountId: event.target.value })}>
        {picker.options.map(({ id, label }) => (
          <option key={id} value={id}>
            {label}
          </option>
        ))}
      </NativeSelect>
    </label>
  );
}
