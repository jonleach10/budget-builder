import type { Reporter } from "@/features/monitoring/reporter";
import { authErrorMessage, refusedWhatWasTyped } from "./authErrorMessage";
import { LoginError, type LoginErrorCode } from "./loginError";

export type AuthResult = { ok: true } | { ok: false; message: string };

export type MfaSetup =
  | { ok: true; factorId: string; qrCode: string; secret: string }
  | { ok: false; message: string };

type Factor = { id: string; status: string };

/** The part of Supabase's MFA client this needs, so tests can pass a fake. */
export type MfaClient = {
  listFactors(): Promise<{ data: { all: Factor[] } | null; error: unknown }>;
  unenroll(params: { factorId: string }): Promise<{ error: unknown }>;
  enroll(params: { factorType: "totp"; issuer: string }): Promise<{
    data: { id: string; totp: { qr_code: string; secret: string } } | null;
    error: unknown;
  }>;
  challengeAndVerify(params: {
    factorId: string;
    code: string;
  }): Promise<{ error: unknown }>;
};

const ALREADY_SET_UP =
  "An authenticator is already set up. Reload this page to continue.";

/** Reports the step that broke, by its code alone, and gives the message for the screen. */
function broken(
  step: LoginErrorCode,
  error: unknown,
  report: Reporter,
): { ok: false; message: string } {
  report(new LoginError(step));
  return { ok: false, message: authErrorMessage(error) };
}

/**
 * Refuses if an authenticator is already verified, because the proxy only
 * checks that on page load and another tab may have finished setup since.
 * Otherwise removes any setup that was started and never finished, because
 * Supabase would keep it and a second attempt could fail.
 */
export async function startMfaSetup(mfa: MfaClient, report: Reporter): Promise<MfaSetup> {
  const { data: factors, error: listError } = await mfa.listFactors();
  if (listError || !factors) return broken("list-authenticators", listError, report);

  if (factors.all.some(({ status }) => status === "verified")) {
    return { ok: false, message: ALREADY_SET_UP };
  }

  for (const factor of factors.all) {
    const { error } = await mfa.unenroll({ factorId: factor.id });
    if (error) return broken("remove-authenticator", error, report);
  }

  const { data, error } = await mfa.enroll({
    factorType: "totp",
    issuer: "Budget Builder",
  });
  if (error || !data) return broken("add-authenticator", error, report);

  return {
    ok: true,
    factorId: data.id,
    qrCode: data.totp.qr_code.trimEnd(),
    secret: data.totp.secret,
  };
}

/** Finishes setup, or checks a code at sign-in, for one known factor. */
export async function confirmMfaCode(
  mfa: MfaClient,
  factorId: string,
  code: string,
  report: Reporter,
): Promise<AuthResult> {
  const { error } = await mfa.challengeAndVerify({
    factorId,
    code: code.replace(/\s/g, ""),
  });
  if (!error) return { ok: true };
  if (refusedWhatWasTyped(error)) return { ok: false, message: authErrorMessage(error) };
  return broken("check-code", error, report);
}

export async function verifyMfaCode(
  mfa: MfaClient,
  code: string,
  report: Reporter,
): Promise<AuthResult> {
  const { data: factors, error } = await mfa.listFactors();
  if (error || !factors) return broken("list-authenticators", error, report);

  const factor = factors.all.find(({ status }) => status === "verified");
  if (!factor) return broken("no-authenticator", undefined, report);

  return confirmMfaCode(mfa, factor.id, code, report);
}
