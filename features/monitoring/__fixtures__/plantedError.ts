import type { createTransport } from "@sentry/nextjs";

/**
 * Made-up private values, one of each kind a report must never carry. Tests
 * put them everywhere an SDK looks, then search what was sent for each one.
 */
export const PLANTED = [
  "SAMPLE REWE",
  "Musterfrau",
  "12.50",
  "1.234,56",
  "1250",
  "DE00123456780000001111",
  "1111",
  "sample.owner@example.com",
  "Chase1111_Activity_20261031.csv",
  "month=2026-10",
  "groceries",
  "sample-session",
  "192.0.2.1",
] as const;

/** One message that quotes them all, with a line the SDK reads as a stack frame. */
export const PLANTED_MESSAGE = `Row failed: ${PLANTED.join(" | ")}\n    at SAMPLE REWE Berlin:12:50`;

export const PLANTED_PATH = "/transactions?month=2026-10&q=SAMPLE%20REWE&category=groceries";

/** An error as it looks in a build, thrown by code at these lines. */
export function plantedError(name: string, lines: readonly string[]): Error {
  const error = Object.assign(new Error(PLANTED_MESSAGE), {
    name,
    cause: new Error("SAMPLE REWE, the cause"),
    row: { description: "SAMPLE REWE", amountMinor: 1250 },
  });
  error.stack = [`${name}: ${PLANTED_MESSAGE}`, ...lines].join("\n");
  return error;
}

type MakeRequest = Parameters<typeof createTransport>[1];

/** Stands in for the network: keeps each request's body, exactly as it would leave. */
export function fakeSender() {
  const bodies: string[] = [];
  const send: MakeRequest = async ({ body }) => {
    bodies.push(typeof body === "string" ? body : new TextDecoder().decode(body));
    return { statusCode: 200 };
  };
  return { bodies, send };
}

/** A body's lines: the wrapper's header, then a header and a payload for each item. */
export function linesOf(body: string): unknown[] {
  return body.split("\n").map((line) => JSON.parse(line) as unknown);
}
