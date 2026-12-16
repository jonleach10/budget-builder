import { secondsLeft, totpCode } from "./totp.ts";
import { SECOND_USER, SIGN_IN_USERS, type SandboxUser } from "./users.ts";

/**
 * Each seeded user with a key, by the name `sandbox:shot --as` takes, plus the
 * second user, whom shots never sign in as.
 */
export const CODE_USERS = {
  owner: SIGN_IN_USERS.owner,
  "second-user": SECOND_USER,
  "us-only-owner": SIGN_IN_USERS["us-only-owner"],
  "new-owner": SIGN_IN_USERS["new-owner"],
} as const satisfies Record<string, SandboxUser>;

export type CodeName = keyof typeof CODE_USERS;

export function codeNameFrom(name: string | undefined): CodeName {
  if (name === undefined || !Object.hasOwn(CODE_USERS, name)) {
    throw new Error(`Refused: sandbox:code takes one of ${Object.keys(CODE_USERS).join(", ")}.`);
  }
  return name as CodeName;
}

export type CodeDeps = {
  /** Reads the user's key file, which the seed writes in this worktree. */
  readKey: (user: SandboxUser) => string;
  copy: (code: string) => void;
  nowSeconds: number;
};

function isMissingFile(error: unknown): boolean {
  return error instanceof Error && "code" in error && error.code === "ENOENT";
}

/**
 * Copies the user's current sign-in code and says how long it has left. It
 * reads only the local key file, and never says the key or the code.
 */
export function copySignInCode(name: string | undefined, { readKey, copy, nowSeconds }: CodeDeps): string {
  const codeName = codeNameFrom(name);
  const user = CODE_USERS[codeName];

  let key: string;
  try {
    key = readKey(user);
  } catch (error) {
    if (!isMissingFile(error)) throw error;
    throw new Error(
      `Refused: ${codeName} has no sign-in key in this worktree. Start the sandbox with npm run sandbox:start, or seed it with npm run sandbox:seed, first.`,
    );
  }

  copy(totpCode(key, nowSeconds));
  const left = secondsLeft(nowSeconds);
  return `Copied the sign-in code for ${codeName}. It has ${left} ${left === 1 ? "second" : "seconds"} left.`;
}
