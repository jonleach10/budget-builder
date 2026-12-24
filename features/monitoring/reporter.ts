import { isReported } from "./errorCode";

/** Takes a failure the app caught, before its message is returned. Never throws. */
export type Reporter = (failure: unknown) => void;

/** A reporter that passes on what the table in errorCode.ts marks as reported. */
export function reporterTo(send: (failure: unknown) => void): Reporter {
  return (failure) => {
    if (!isReported(failure)) return;
    try {
      send(failure);
    } catch {
      // A report that can't be sent must not change what the owner sees.
    }
  };
}
