export type TestErrorCode = "test-error";

/** Thrown on purpose by /test-error, to check that a crash shows the error page and is reported. */
export class TestError extends Error {
  readonly code: TestErrorCode = "test-error";

  constructor() {
    super("This crash was made on purpose.");
    this.name = "TestError";
  }
}
