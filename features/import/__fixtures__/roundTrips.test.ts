import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { roundTripNetwork } from "./roundTrips";

/** In pretend time, so a slow machine can't change what these say. */
beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

const work = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

it("waits for work that's slow to ask for something", async () => {
  const network = roundTripNetwork();
  const done = network.run(work(1_000).then(() => network.request("late")));

  await vi.advanceTimersByTimeAsync(2_000);
  await done;
  expect(network.rounds()).toBe(1);
});

it("counts requests that don't wait on each other as one round, though one is asked for later", async () => {
  const network = roundTripNetwork();
  const done = network.run(
    Promise.all([
      network.request("at once"),
      work(30).then(() => network.request("after some hashing")),
    ]),
  );

  await vi.advanceTimersByTimeAsync(1_000);
  await done;
  expect(network.rounds()).toBe(1);
});

it("counts a request that waits on another as a round of its own", async () => {
  const network = roundTripNetwork();
  const done = network.run(network.request("first").then(() => network.request("second")));

  await vi.advanceTimersByTimeAsync(1_000);
  await done;
  expect(network.rounds()).toBe(2);
});

it("still says when the work is stuck, before a test's own limit of 5 seconds", async () => {
  const network = roundTripNetwork();
  const said = expect(network.run(new Promise(() => {}))).rejects.toThrow("The work is stuck");

  await vi.advanceTimersByTimeAsync(4_000);
  await said;
});
