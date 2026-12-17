import { readFileSync, writeFileSync } from "node:fs";

/**
 * The sandbox's made-up users. They exist only in the local stack, so they
 * couldn't sign in to hosted. Each TOTP secret changes with every seed and
 * stays out of git.
 */
export type Credentials = { email: string; password: string };

export type SandboxUser = Credentials & { totpFile: string };

/** Owns every seeded row. */
export const OWNER: SandboxUser = {
  email: "owner@sandbox.invalid",
  password: "sandbox-only-password",
  totpFile: "sandbox/.owner-totp",
};

/** Owns no rows, so the security checks can try the owner's rows as someone else. */
export const SECOND_USER: SandboxUser = {
  email: "second-user@sandbox.invalid",
  password: "sandbox-only-second-password",
  totpFile: "sandbox/.second-user-totp",
};

/** Chose US Only, and owns Chase accounts alone with a year of rows. */
export const US_ONLY_OWNER: SandboxUser = {
  email: "us-only-owner@sandbox.invalid",
  password: "sandbox-only-us-only-password",
  totpFile: "sandbox/.us-only-owner-totp",
};

/** Has an authenticator and no settings yet, so signing in opens the setup step. */
export const NEW_OWNER: SandboxUser = {
  email: "new-owner@sandbox.invalid",
  password: "sandbox-only-new-owner-password",
  totpFile: "sandbox/.new-owner-totp",
};

/** The users the seed gives an authenticator. */
export const SANDBOX_USERS: readonly SandboxUser[] = [
  OWNER,
  SECOND_USER,
  US_ONLY_OWNER,
  NEW_OWNER,
];

/** The users a shot can run as, by the name `--as` takes. The fake owner is the default. */
export const SIGN_IN_USERS = {
  owner: OWNER,
  "us-only-owner": US_ONLY_OWNER,
  "new-owner": NEW_OWNER,
} as const satisfies Record<string, SandboxUser>;

export type SignInName = keyof typeof SIGN_IN_USERS;

function isSignInName(name: string | undefined): name is SignInName {
  return name !== undefined && Object.hasOwn(SIGN_IN_USERS, name);
}

/** The user named after `--as`, or the fake owner with no `--as`. */
export function signInNameFrom(flags: readonly (string | undefined)[]): SignInName {
  const at = flags.indexOf("--as");
  if (at === -1) return "owner";

  const name = flags[at + 1];
  if (!isSignInName(name)) {
    throw new Error(
      `Refused: --as takes one of ${Object.keys(SIGN_IN_USERS).join(", ")}.`,
    );
  }
  return name;
}

/** Each user's saved session, which stays out of git. */
export function sessionFile(name: SignInName): string {
  return name === "owner" ? "sandbox/.session.json" : `sandbox/.session-${name}.json`;
}

/**
 * Has a password and no authenticator, so the launch check can run MFA setup
 * without touching the users the other checks need. Owns no rows.
 */
export const SETUP_USER: Credentials = {
  email: "setup-user@sandbox.invalid",
  password: "sandbox-only-setup-password",
};

export function saveTotpSecret(user: SandboxUser, secret: string): void {
  writeFileSync(user.totpFile, secret);
}

export function readTotpSecret(user: SandboxUser): string {
  return readFileSync(user.totpFile, "utf8");
}
