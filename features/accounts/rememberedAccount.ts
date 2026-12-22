import { useSyncExternalStore } from "react";
import {
  accountHref,
  EXPIRE_OLD_LAST_ACCOUNT_COOKIE,
  lastAccountCookie,
  lastAccountIn,
} from "./accountParams";

/** The bare Accounts address, which shows the account in the last-account cookie. */
export const ACCOUNTS_PATH = "/accounts";

/**
 * Where a link to Accounts goes: the remembered account, by name. The browser
 * keeps pages by address, so a named address can't show an account picked
 * since, as the bare one could. The bare address is only for when no account
 * is remembered.
 */
export function accountsHref(remembered: string | null): string {
  return remembered === null ? ACCOUNTS_PATH : accountHref(remembered);
}

/** The account any tab showed last, as the last-account cookie holds it. */
export type RememberedAccount = {
  current(): string | null;
  /** Called as Accounts shows an account: writes the cookie, then tells listeners. */
  remember(accountId: string): void;
  subscribe(onChange: () => void): () => void;
};

export function createRememberedAccount(): RememberedAccount {
  const listeners = new Set<() => void>();

  return {
    current: () => lastAccountIn(document.cookie),
    remember(accountId) {
      document.cookie = EXPIRE_OLD_LAST_ACCOUNT_COOKIE;
      document.cookie = lastAccountCookie(accountId);
      for (const listener of listeners) listener();
    },
    subscribe(onChange) {
      listeners.add(onChange);
      // Another tab may have shown another account. The owner has to come back
      // to this one to click here, so its links read the cookie again then.
      window.addEventListener("focus", onChange);
      document.addEventListener("visibilitychange", onChange);
      return () => {
        listeners.delete(onChange);
        window.removeEventListener("focus", onChange);
        document.removeEventListener("visibilitychange", onChange);
      };
    },
  };
}

/** The tab's one copy. It holds no account itself, so a server never does either. */
export const rememberedAccount = createRememberedAccount();

/** The address for a link to Accounts. A server render has no account, so it's the bare one. */
export function useAccountsHref(): string {
  const remembered = useSyncExternalStore(
    rememberedAccount.subscribe,
    rememberedAccount.current,
    () => null,
  );
  return accountsHref(remembered);
}
