import { describe, expect, it } from "vitest";
import { benchAppEnv } from "./appEnv.ts";

describe("benchAppEnv", () => {
  it("blanks Sentry's key and upload token, so one in the shell never reaches the build", () => {
    const shell = {
      NEXT_PUBLIC_SENTRY_DSN: "https://key@example.com/1",
      SENTRY_AUTH_TOKEN: "synthetic-token",
      PATH: "/usr/bin",
    };

    // cli.ts lays these settings over the shell's, for the build and the server.
    expect({ ...shell, ...benchAppEnv("http://127.0.0.1:54330", "synthetic-key") }).toEqual({
      NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54330",
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "synthetic-key",
      NEXT_PUBLIC_SENTRY_DSN: "",
      SENTRY_AUTH_TOKEN: "",
      PATH: "/usr/bin",
    });
  });
});
