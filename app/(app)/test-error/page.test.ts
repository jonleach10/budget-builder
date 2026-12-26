import { beforeEach, describe, expect, it, vi } from "vitest";
import { requireSession } from "@/features/auth/requireSession";
import UnknownAddress from "../[...path]/page";
import TestErrorPage from "./page";

vi.mock("@/features/auth/requireSession", () => ({ requireSession: vi.fn() }));

/** What redirect() throws, for a session that has to go to Log In or Enter Code first. */
const SENT_AWAY = Object.assign(new Error("NEXT_REDIRECT"), { digest: "NEXT_REDIRECT;replace;/login/mfa;307;" });

beforeEach(() => {
  vi.mocked(requireSession).mockReset();
});

describe("/test-error", () => {
  it("crashes with its own code for a full session", async () => {
    await expect(TestErrorPage()).rejects.toMatchObject({ name: "TestError", code: "test-error" });
    expect(requireSession).toHaveBeenCalledOnce();
  });

  it("sends anyone else away, and doesn't crash", async () => {
    vi.mocked(requireSession).mockRejectedValue(SENT_AWAY);

    await expect(TestErrorPage()).rejects.toBe(SENT_AWAY);
  });
});

describe("an address that isn't a screen", () => {
  it("answers 404 for a full session", async () => {
    await expect(UnknownAddress()).rejects.toMatchObject({ digest: "NEXT_HTTP_ERROR_FALLBACK;404" });
    expect(requireSession).toHaveBeenCalledOnce();
  });

  it("sends anyone else away first", async () => {
    vi.mocked(requireSession).mockRejectedValue(SENT_AWAY);

    await expect(UnknownAddress()).rejects.toBe(SENT_AWAY);
  });
});
