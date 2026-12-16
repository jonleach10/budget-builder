import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { CODE_USERS, codeNameFrom, copySignInCode, type CodeDeps } from "./code.ts";
import { secondsLeft } from "./totp.ts";
import { NEW_OWNER, OWNER, SANDBOX_USERS, SECOND_USER, US_ONLY_OWNER, type SandboxUser } from "./users.ts";

/** RFC 6238 appendix B's SHA-1 seed, "12345678901234567890", in base32. */
const RFC_SECRET = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ";

const NAMES = "owner, second-user, us-only-owner, new-owner";

/** A key file per user, read from memory, and a clipboard that records what it's given. */
function fakes(keys: Partial<Record<string, string>>, nowSeconds = 59) {
  const copied: string[] = [];
  const deps: CodeDeps = {
    readKey: (user: SandboxUser) => {
      const key = keys[user.totpFile];
      if (key === undefined) {
        throw Object.assign(new Error(`ENOENT: no such file or directory, open '${user.totpFile}'`), {
          code: "ENOENT",
        });
      }
      return key;
    },
    copy: (text) => copied.push(text),
    nowSeconds,
  };
  return { deps, copied };
}

describe("codeNameFrom", () => {
  it("takes the names sandbox:shot --as takes, and the second user", () => {
    expect(Object.keys(CODE_USERS)).toEqual(["owner", "second-user", "us-only-owner", "new-owner"]);
    expect(CODE_USERS).toEqual({
      owner: OWNER,
      "second-user": SECOND_USER,
      "us-only-owner": US_ONLY_OWNER,
      "new-owner": NEW_OWNER,
    });
  });

  it("names every user the seed gives a key", () => {
    expect(new Set(Object.values(CODE_USERS))).toEqual(new Set(SANDBOX_USERS));
  });

  it.each(Object.keys(CODE_USERS))("takes %s", (name) => {
    expect(codeNameFrom(name)).toBe(name);
  });

  it.each([[undefined], [""], ["Owner"], ["setup-user"], ["--as"], ["toString"], ["__proto__"]])(
    "refuses %j, naming the users it knows",
    (name) => {
      expect(() => codeNameFrom(name)).toThrow(`Refused: sandbox:code takes one of ${NAMES}.`);
    },
  );
});

describe("secondsLeft", () => {
  it.each([
    [0, 30],
    [1, 29],
    [29, 1],
    [29.5, 1],
    [30, 30],
    [59, 1],
    [60.25, 30],
  ])("at %d seconds the code has %i seconds left", (seconds, left) => {
    expect(secondsLeft(seconds)).toBe(left);
  });
});

describe("copySignInCode", () => {
  it("copies the code an authenticator shows at that moment", () => {
    const { deps, copied } = fakes({ [OWNER.totpFile]: RFC_SECRET }, 59);
    copySignInCode("owner", deps);
    // RFC 6238's 6-digit code at 59 seconds.
    expect(copied).toEqual(["287082"]);
  });

  it("reads the named user's own key", () => {
    const { deps, copied } = fakes({ [NEW_OWNER.totpFile]: RFC_SECRET }, 1111111109);
    copySignInCode("new-owner", deps);
    expect(copied).toEqual(["081804"]);
  });

  it("says who the code is for and how long it has left, and never the key or the code", () => {
    const { deps } = fakes({ [SECOND_USER.totpFile]: RFC_SECRET }, 59);
    const said = copySignInCode("second-user", deps);
    expect(said).toBe("Copied the sign-in code for second-user. It has 1 second left.");
    expect(said).not.toContain(RFC_SECRET);
    expect(said).not.toContain("287082");
  });

  it("counts seconds in the plural", () => {
    const { deps } = fakes({ [US_ONLY_OWNER.totpFile]: RFC_SECRET }, 1111111111);
    expect(copySignInCode("us-only-owner", deps)).toBe(
      "Copied the sign-in code for us-only-owner. It has 29 seconds left.",
    );
  });

  it("refuses an unknown name before reading any key or copying", () => {
    const read: string[] = [];
    const { deps, copied } = fakes({});
    expect(() =>
      copySignInCode("nobody", { ...deps, readKey: (user) => (read.push(user.totpFile), RFC_SECRET) }),
    ).toThrow(`Refused: sandbox:code takes one of ${NAMES}.`);
    expect(read).toEqual([]);
    expect(copied).toEqual([]);
  });

  it("says to start or seed the sandbox when the key file is missing", () => {
    const { deps, copied } = fakes({});
    expect(() => copySignInCode("owner", deps)).toThrow(
      "Refused: owner has no sign-in key in this worktree. Start the sandbox with npm run sandbox:start, or seed it with npm run sandbox:seed, first.",
    );
    expect(copied).toEqual([]);
  });

  it("passes on any other error reading the key", () => {
    const { deps } = fakes({});
    const denied = Object.assign(new Error("EACCES: permission denied"), { code: "EACCES" });
    expect(() =>
      copySignInCode("owner", {
        ...deps,
        readKey: () => {
          throw denied;
        },
      }),
    ).toThrow(denied);
  });

  describe("with key files on disk", () => {
    let folder = "";

    afterEach(() => {
      if (folder) rmSync(folder, { recursive: true, force: true });
    });

    function onDisk(): CodeDeps["readKey"] {
      folder = mkdtempSync(join(tmpdir(), "sandbox-code-"));
      return (user) => readFileSync(join(folder, user.totpFile), "utf8");
    }

    it("reads the file the seed writes", () => {
      const readKey = onDisk();
      const path = join(folder, OWNER.totpFile);
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, RFC_SECRET);
      const { deps, copied } = fakes({}, 59);
      copySignInCode("owner", { ...deps, readKey });
      expect(copied).toEqual(["287082"]);
    });

    it("refuses a missing file the way it refuses a missing key", () => {
      const readKey = onDisk();
      const { deps } = fakes({});
      expect(() => copySignInCode("owner", { ...deps, readKey })).toThrow(
        "Refused: owner has no sign-in key in this worktree.",
      );
    });
  });
});
