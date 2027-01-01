import { vi } from "vitest";

/**
 * What a browser does with an error nothing caught, for tests that run the
 * browser's half of the SDK in Node: it sends the page an event. The SDK adds its
 * listeners once and keeps them, so every test shares these.
 */
const page = new EventTarget();

/** Lets the SDK listen, as `window` does. Call it before the SDK starts. */
export function stubBrowserEvents(): void {
  vi.stubGlobal("addEventListener", page.addEventListener.bind(page));
  vi.stubGlobal("removeEventListener", page.removeEventListener.bind(page));
  vi.stubGlobal("dispatchEvent", page.dispatchEvent.bind(page));
}

/** An error nothing caught, or one the app handed to `reportError`. */
export function sendUncaught(error: unknown, filename: string): void {
  page.dispatchEvent(
    new ErrorEvent("error", { message: String(error), filename, lineno: 12, colno: 3456, error, cancelable: true }),
  );
}

/** A promise that was rejected, and nothing handled it. */
export function sendRejection(reason: unknown): void {
  page.dispatchEvent(Object.assign(new Event("unhandledrejection", { cancelable: true }), { reason }));
}
