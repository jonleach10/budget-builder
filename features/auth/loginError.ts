export type LoginErrorCode =
  | "add-authenticator"
  | "check-code"
  | "list-authenticators"
  | "load-log-out"
  | "log-in"
  | "log-out"
  | "no-authenticator"
  | "remove-authenticator";

/**
 * A step of logging in or out that broke. It takes a code only, so the address,
 * password, code or key the step was given can't be passed to a report.
 */
export class LoginError extends Error {
  readonly code: LoginErrorCode;

  constructor(code: LoginErrorCode) {
    super("A step of logging in or out failed.");
    this.name = "LoginError";
    this.code = code;
  }
}
