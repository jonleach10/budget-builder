import { expect, it } from "vitest";
import { appEnv } from "./appEnv.ts";

it("blanks the error report settings over a real key or token in the shell", () => {
  const shell = { NEXT_PUBLIC_SENTRY_DSN: "https://realkey@o0.ingest.example.com/1", SENTRY_AUTH_TOKEN: "a-real-token" };

  expect({ ...shell, ...appEnv("http://127.0.0.1:54321", "a-key") }).toEqual({
    NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321",
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "a-key",
    NEXT_PUBLIC_SENTRY_DSN: "",
    SENTRY_AUTH_TOKEN: "",
  });
});
