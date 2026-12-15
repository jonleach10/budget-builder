import { describe, expect, it, vi } from "vitest";
import { lastAccountCookie } from "./accountParams";
import {
  ACCOUNTS_PATH,
  accountsHref,
  createRememberedAccount,
} from "./rememberedAccount";

describe("accountsHref", () => {
  it("is the bare address until the tab has shown an account", () => {
    // The bare address shows the account in the last-account cookie.
    expect(ACCOUNTS_PATH).toBe("/accounts");
    expect(accountsHref(null)).toBe("/accounts");
  });

  it("names the account once it's known, for the default period", () => {
    expect(accountsHref("acc-card")).toBe("/accounts?account=acc-card");
  });
});

describe("createRememberedAccount", () => {
  it("knows no account at first", () => {
    const remembered = createRememberedAccount(vi.fn());

    expect(remembered.current()).toBeNull();
  });

  it("writes the same last-account cookie the picker always wrote", () => {
    const writeCookie = vi.fn();
    const remembered = createRememberedAccount(writeCookie);

    remembered.remember("acc-card");

    expect(writeCookie).toHaveBeenCalledWith(lastAccountCookie("acc-card"));
  });

  it("follows the account shown last, so a link never names the one before", () => {
    // A page fetched ahead or visited is kept by address. With the account in
    // the address, a kept page is always the account the link names.
    const remembered = createRememberedAccount(vi.fn());

    remembered.remember("acc-card");
    expect(accountsHref(remembered.current())).toBe("/accounts?account=acc-card");

    remembered.remember("acc-giro");
    expect(accountsHref(remembered.current())).toBe("/accounts?account=acc-giro");
  });

  it("tells its listeners when the account changes, and only then", () => {
    const remembered = createRememberedAccount(vi.fn());
    const onChange = vi.fn();
    const stop = remembered.subscribe(onChange);

    remembered.remember("acc-card");
    remembered.remember("acc-card");
    expect(onChange).toHaveBeenCalledTimes(1);

    remembered.remember("acc-giro");
    expect(onChange).toHaveBeenCalledTimes(2);

    stop();
    remembered.remember("acc-card");
    expect(onChange).toHaveBeenCalledTimes(2);
  });

  it("writes the cookie on every showing, as the picker did, even for the same account", () => {
    const writeCookie = vi.fn();
    const remembered = createRememberedAccount(writeCookie);

    remembered.remember("acc-card");
    remembered.remember("acc-card");

    expect(writeCookie).toHaveBeenCalledTimes(2);
  });
});
