export type Settled<Value> = { value: Value } | { error: unknown };

/**
 * Holds a read's failure until its value is needed, so a read started early, and
 * then not needed, can't fail what doesn't use it.
 */
export function settle<Value>(read: Promise<Value>): Promise<Settled<Value>> {
  return read.then(
    (value) => ({ value }),
    (error: unknown) => ({ error }),
  );
}

/** The value, or the read's failure thrown where it's needed. */
export function unsettle<Value>(settled: Settled<Value>): Value {
  if ("error" in settled) throw settled.error;
  return settled.value;
}
