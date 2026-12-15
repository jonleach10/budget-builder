import { useSyncExternalStore } from "react";
import { accountHref, lastAccountCookie } from "./accountParams";

/** The bare Accounts address, which shows the account in the last-account cookie. */
export const ACCOUNTS_PATH = "/accounts";

/**
 * Where a link to Accounts goes: the account shown last, by name, once the tab
 * knows it. The browser keeps pages by address, so a named address can't show
 * an account picked since, as the bare one could. The tab can't read the cookie
 * itself off Accounts (its path is /accounts), so until Accounts has shown an
 * account in this tab, the link is the bare address and the server reads it.
 */
export function accountsHref(remembered: string | null): string {
  return remembered === null ? ACCOUNTS_PATH : accountHref(remembered);
}

/** The account Accounts showed last in this tab: the one the last-account cookie holds. */
export type RememberedAccount = {
  current(): string | null;
  /** Called as Accounts shows an account: writes the cookie, then tells listeners of a change. */
  remember(accountId: string): void;
  subscribe(onChange: () => void): () => void;
};

export function createRememberedAccount(
  writeCookie: (cookie: string) => void,
): RememberedAccount {
  let shown: string | null = null;
  const listeners = new Set<() => void>();

  return {
    current: () => shown,
    remember(accountId) {
      writeCookie(lastAccountCookie(accountId));
      if (accountId === shown) return;
      shown = accountId;
      for (const listener of listeners) listener();
    },
    subscribe(onChange) {
      listeners.add(onChange);
      return () => {
        listeners.delete(onChange);
      };
    },
  };
}

/** The browser's one copy. Only effects call `remember`, so a server never holds an account. */
export const rememberedAccount = createRememberedAccount((cookie) => {
  document.cookie = cookie;
});

/** The address for a link to Accounts. A server render has no account, so it's the bare one. */
export function useAccountsHref(): string {
  const remembered = useSyncExternalStore(
    rememberedAccount.subscribe,
    rememberedAccount.current,
    () => null,
  );
  return accountsHref(remembered);
}
