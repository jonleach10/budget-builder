/**
 * A pretend network that counts round trips. Every request waits until the
 * test releases a round, and a round releases every request waiting at that
 * moment, as if each took the same time and the work between them took none.
 * So the number of rounds is the number of round trips a user waits through
 * in a row, and the log says which requests share a round.
 */
export type RoundTripLog = { label: string; round: number }[];

/** Far longer than the work between two requests takes, and under a test's own limit of 5 seconds. */
const LONGEST_WORK_MS = 3_000;

export function roundTripNetwork() {
  let waiting: (() => void)[] = [];
  let rounds = 0;
  const log: RoundTripLog = [];

  /** Resolves when the round it joins is released. */
  function request(label: string): Promise<void> {
    log.push({ label, round: rounds + 1 });
    return new Promise((resolve) => waiting.push(resolve));
  }

  /**
   * Lets work that isn't waiting on the network, such as hashing, finish first. Too
   * short, and on a busy machine a request that belongs to a round misses it.
   */
  async function settle(): Promise<void> {
    for (let pass = 0; pass < 50; pass++) {
      await new Promise((resolve) => setTimeout(resolve, 1));
    }
  }

  /** Releases rounds until `work` finishes, and returns what it gave. */
  async function run<T>(work: Promise<T>): Promise<T> {
    let finished = false;
    work.then(
      () => (finished = true),
      () => (finished = true),
    );

    for (;;) {
      // On a busy machine the work before a request can outlast one settling.
      const giveUpAt = Date.now() + LONGEST_WORK_MS;
      do {
        await settle();
      } while (!finished && waiting.length === 0 && Date.now() < giveUpAt);
      if (finished) return work;
      if (waiting.length === 0) {
        throw new Error("The work is stuck with no request waiting.");
      }
      rounds += 1;
      const released = waiting;
      waiting = [];
      released.forEach((resolve) => resolve());
    }
  }

  return { request, run, log, rounds: () => rounds };
}

export type RoundTripNetwork = ReturnType<typeof roundTripNetwork>;
