import { AuthApiError, AuthRetryableFetchError, AuthSessionMissingError } from "@supabase/supabase-js";
import { describe, expect, it, vi } from "vitest";
import { expectReports } from "@/features/monitoring/__fixtures__/expectReports";
import { fakeReporter, ignoreReports } from "@/features/monitoring/__fixtures__/fakeReporter";
import {
  confirmMfaCode,
  startMfaSetup,
  verifyMfaCode,
  type MfaClient,
} from "./mfa";

const ENROLLED = {
  id: "new-factor",
  totp: { qr_code: "data:image/svg+xml;utf-8,<svg/>", secret: "SYNTHETICSECRET" },
};

function fakeMfa(factors: { id: string; status: string }[] = []) {
  return {
    listFactors: vi.fn(async () => ({
      data: { all: factors, totp: factors },
      error: null as unknown,
    })),
    unenroll: vi.fn(async () => ({ error: null as unknown })),
    enroll: vi.fn(async () => ({ data: ENROLLED, error: null as unknown })),
    challengeAndVerify: vi.fn(async () => ({ error: null as unknown })),
  } satisfies MfaClient;
}

describe("startMfaSetup", () => {
  it("enrolls an authenticator app and returns what the screen shows", async () => {
    const mfa = fakeMfa();

    expect(await startMfaSetup(mfa, ignoreReports)).toEqual({
      ok: true,
      factorId: "new-factor",
      qrCode: ENROLLED.totp.qr_code,
      secret: "SYNTHETICSECRET",
    });
    expect(mfa.enroll).toHaveBeenCalledWith({
      factorType: "totp",
      issuer: "Budget Builder",
    });
  });

  it("drops the newline Supabase ends a QR code with, which next/image refuses", async () => {
    const mfa = fakeMfa();
    mfa.enroll.mockResolvedValue({
      data: {
        ...ENROLLED,
        totp: { ...ENROLLED.totp, qr_code: `${ENROLLED.totp.qr_code}\n` },
      },
      error: null,
    });

    const setup = await startMfaSetup(mfa, ignoreReports);

    expect(setup).toMatchObject({ qrCode: ENROLLED.totp.qr_code });
  });

  it("removes an abandoned setup first, so setup can restart", async () => {
    const mfa = fakeMfa([{ id: "abandoned", status: "unverified" }]);

    await startMfaSetup(mfa, ignoreReports);

    expect(mfa.unenroll).toHaveBeenCalledWith({ factorId: "abandoned" });
    expect(mfa.unenroll.mock.invocationCallOrder[0]).toBeLessThan(
      mfa.enroll.mock.invocationCallOrder[0],
    );
  });

  it("refuses to start with a verified factor, and changes nothing", async () => {
    const mfa = fakeMfa([
      { id: "abandoned", status: "unverified" },
      { id: "in-use", status: "verified" },
    ]);

    expect(await startMfaSetup(mfa, ignoreReports)).toEqual({
      ok: false,
      message: "An authenticator is already set up. Reload this page to continue.",
    });
    expect(mfa.unenroll).not.toHaveBeenCalled();
    expect(mfa.enroll).not.toHaveBeenCalled();
  });

  it("reports a failure to list factors and enrolls nothing", async () => {
    const mfa = fakeMfa();
    mfa.listFactors.mockResolvedValue({
      data: { all: [], totp: [] },
      error: new Error("failed"),
    });

    expect((await startMfaSetup(mfa, ignoreReports)).ok).toBe(false);
    expect(mfa.enroll).not.toHaveBeenCalled();
  });

  it("reports a failure to remove an abandoned setup", async () => {
    const mfa = fakeMfa([{ id: "abandoned", status: "unverified" }]);
    mfa.unenroll.mockResolvedValue({ error: new Error("failed") });

    expect((await startMfaSetup(mfa, ignoreReports)).ok).toBe(false);
    expect(mfa.enroll).not.toHaveBeenCalled();
  });

  it("reports a failure to enroll", async () => {
    const mfa = fakeMfa();
    mfa.enroll.mockResolvedValue({ data: ENROLLED, error: new Error("failed") });

    expect((await startMfaSetup(mfa, ignoreReports)).ok).toBe(false);
  });
});

describe("confirmMfaCode", () => {
  it("checks the code against the new factor", async () => {
    const mfa = fakeMfa();

    expect(await confirmMfaCode(mfa, "new-factor", "123456", ignoreReports)).toEqual({
      ok: true,
    });
    expect(mfa.challengeAndVerify).toHaveBeenCalledWith({
      factorId: "new-factor",
      code: "123456",
    });
  });

  it("removes spaces, which authenticator apps often show in a code", async () => {
    const mfa = fakeMfa();

    await confirmMfaCode(mfa, "new-factor", " 123 456 ", ignoreReports);

    expect(mfa.challengeAndVerify).toHaveBeenCalledWith({
      factorId: "new-factor",
      code: "123456",
    });
  });

  it("reports a wrong code", async () => {
    const mfa = fakeMfa();
    mfa.challengeAndVerify.mockResolvedValue({ error: new Error("failed") });

    expect((await confirmMfaCode(mfa, "new-factor", "000000", ignoreReports)).ok).toBe(false);
  });
});

describe("verifyMfaCode", () => {
  it("checks the code against the verified factor", async () => {
    const mfa = fakeMfa([
      { id: "abandoned", status: "unverified" },
      { id: "in-use", status: "verified" },
    ]);

    expect(await verifyMfaCode(mfa, "123456", ignoreReports)).toEqual({ ok: true });
    expect(mfa.challengeAndVerify).toHaveBeenCalledWith({
      factorId: "in-use",
      code: "123456",
    });
  });

  it("reports having no verified factor", async () => {
    const mfa = fakeMfa([{ id: "abandoned", status: "unverified" }]);

    expect((await verifyMfaCode(mfa, "123456", ignoreReports)).ok).toBe(false);
    expect(mfa.challengeAndVerify).not.toHaveBeenCalled();
  });

  it("reports a failure to list factors", async () => {
    const mfa = fakeMfa();
    mfa.listFactors.mockResolvedValue({
      data: { all: [], totp: [] },
      error: new Error("failed"),
    });

    expect((await verifyMfaCode(mfa, "123456", ignoreReports)).ok).toBe(false);
  });
});

describe("what's reported", () => {
  const VERIFIED = [{ id: "in-use", status: "verified" }];
  const ABANDONED = [{ id: "abandoned", status: "unverified" }];
  const UNREACHABLE = new AuthRetryableFetchError("SAMPLE text", 0);

  function setup(factors?: { id: string; status: string }[]) {
    return { mfa: fakeMfa(factors), ...fakeReporter() };
  }

  it("is nothing when setup and a code work", async () => {
    const { mfa, report, reported } = setup();
    await startMfaSetup(mfa, report);
    await confirmMfaCode(mfa, "new-factor", "123456", report);
    const inUse = setup(VERIFIED);
    await verifyMfaCode(inUse.mfa, "123456", inUse.report);

    expectReports([...reported, ...inUse.reported], []);
  });

  it.each([
    ["the login service refuses", UNREACHABLE],
    ["it answers with nothing", null],
  ])("is the list of authenticators, when %s", async (_name, error) => {
    const { mfa, report, reported } = setup();
    mfa.listFactors.mockResolvedValue({ data: null as never, error });
    await startMfaSetup(mfa, report);
    await verifyMfaCode(mfa, "123456", report);

    expectReports(reported, ["list-authenticators", "list-authenticators"]);
  });

  it("is an abandoned setup that can't be removed", async () => {
    const { mfa, report, reported } = setup(ABANDONED);
    mfa.unenroll.mockResolvedValue({ error: UNREACHABLE });
    await startMfaSetup(mfa, report);

    expectReports(reported, ["remove-authenticator"]);
  });

  it("is an authenticator that can't be added, without its key", async () => {
    const { mfa, report, reported } = setup();
    mfa.enroll.mockResolvedValue({ data: ENROLLED, error: UNREACHABLE });
    await startMfaSetup(mfa, report);

    expectReports(reported, ["add-authenticator"]);
  });

  it("is a code check with no authenticator to check, which the proxy shouldn't allow", async () => {
    const { mfa, report, reported } = setup(ABANDONED);
    await verifyMfaCode(mfa, "123456", report);

    expectReports(reported, ["no-authenticator"]);
  });

  it.each([
    ["a session that ended elsewhere", new AuthSessionMissingError()],
    ["a session the service no longer renews", new AuthApiError("SAMPLE text", 400, "refresh_token_not_found")],
  ])("isn't %s, whatever the step", async (_name, error) => {
    const listing = setup();
    listing.mfa.listFactors.mockResolvedValue({ data: null as never, error });
    await startMfaSetup(listing.mfa, listing.report);
    await verifyMfaCode(listing.mfa, "123456", listing.report);
    const removing = setup(ABANDONED);
    removing.mfa.unenroll.mockResolvedValue({ error });
    await startMfaSetup(removing.mfa, removing.report);
    const adding = setup();
    adding.mfa.enroll.mockResolvedValue({ data: ENROLLED, error });
    await startMfaSetup(adding.mfa, adding.report);
    const checking = setup(VERIFIED);
    checking.mfa.challengeAndVerify.mockResolvedValue({ error });
    await verifyMfaCode(checking.mfa, "123456", checking.report);

    expectReports([listing, removing, adding, checking].flatMap(({ reported }) => reported), []);
  });


  it("isn't an authenticator that's already set up", async () => {
    const { mfa, report, reported } = setup(VERIFIED);
    await startMfaSetup(mfa, report);

    expectReports(reported, []);
  });

  it.each([
    ["a wrong code", new AuthApiError("SAMPLE 123456", 422, "mfa_verification_failed")],
    ["an expired code", new AuthApiError("SAMPLE 123456", 422, "mfa_challenge_expired")],
    ["too many tries", new AuthApiError("SAMPLE 123456", 429, "over_request_rate_limit")],
  ])("isn't %s", async (_name, error) => {
    const { mfa, report, reported } = setup(VERIFIED);
    mfa.challengeAndVerify.mockResolvedValue({ error });
    await verifyMfaCode(mfa, "123456", report);
    await confirmMfaCode(mfa, "new-factor", "123456", report);

    expectReports(reported, []);
  });

  it.each([
    ["the service can't be reached", UNREACHABLE],
    ["the service breaks", new AuthApiError("SAMPLE 123456", 500, "unexpected_failure")],
    ["something nobody expected goes wrong", new TypeError("SAMPLE 123456")],
  ])("is a code that can't be checked because %s, without the code", async (_name, error) => {
    const { mfa, report, reported } = setup(VERIFIED);
    mfa.challengeAndVerify.mockResolvedValue({ error });
    await verifyMfaCode(mfa, "123456", report);

    expectReports(reported, ["check-code"]);
    expect(JSON.stringify(reported)).not.toContain("123456");
  });
});
