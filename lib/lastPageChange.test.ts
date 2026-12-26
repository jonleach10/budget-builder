import { describe, expect, it, vi } from "vitest";
import { keepLastPageChange, type PageWindow } from "./lastPageChange";

/** The headers Next's router sends for a page, and for a page fetched ahead. */
const PAGE = { headers: { rsc: "1", "next-router-state-tree": "x" } };
const AHEAD = { headers: { rsc: "1", "next-router-prefetch": "1" } };

const LOST = new TypeError("Load failed");

/** One answer the test gives by hand. */
function answer() {
  let give: (response: Response) => void = () => {};
  let lose: (error: unknown) => void = () => {};
  const reply = new Promise<Response>((resolve, reject) => {
    give = resolve;
    lose = reject;
  });
  return { reply, give, lose };
}

/** A window whose replies the test gives in turn, with no real waiting between tries. */
function setUp(...replies: Promise<Response>[]) {
  const sent = vi.fn<typeof fetch>(() => replies.shift() ?? new Promise(() => {}));
  const win: PageWindow = { fetch: sent, location: { href: "https://app.example/accounts" } };
  const waits: number[] = [];
  const pageChanged = keepLastPageChange(win, async (milliseconds) => {
    waits.push(milliseconds);
  });
  return { win, sent, waits, pageChanged };
}

/** Whether the promise has settled, once everything already due has run. */
async function settled(promise: Promise<unknown>): Promise<boolean> {
  let done = false;
  const mark = () => {
    done = true;
  };
  promise.then(mark, mark);
  await new Promise((resolve) => setTimeout(resolve, 0));
  return done;
}

/** A reply whose connection drops after its first bytes. */
function cutOff(): Response {
  let pulls = 0;
  return new Response(
    new ReadableStream({
      pull(controller) {
        pulls += 1;
        if (pulls === 1) controller.enqueue(new TextEncoder().encode("half"));
        else controller.error(LOST);
      },
    }),
  );
}

describe("a page request that's lost", () => {
  it("fails for the latest page change, so Next loads that address in full", async () => {
    const { win, sent, pageChanged } = setUp(Promise.reject(LOST));
    pageChanged();

    await expect(win.fetch("/accounts?account=a", PAGE)).rejects.toBe(LOST);
    expect(sent).toHaveBeenCalledTimes(1);
  });

  it("is asked for again once there's a newer page change, and never fails", async () => {
    const first = answer();
    const { win, sent, waits, pageChanged } = setUp(
      first.reply,
      Promise.reject(LOST),
      Promise.resolve(new Response("page")),
    );
    pageChanged();
    const older = win.fetch("/accounts?account=a", PAGE);
    pageChanged();
    first.lose(LOST);

    expect(await (await older).text()).toBe("page");
    expect(sent.mock.calls).toEqual(Array(3).fill(["/accounts?account=a", PAGE]));
    expect(waits).toEqual([250, 500]);
  });

  it("is asked for again when the address changed with no request, as a view does", async () => {
    const first = answer();
    const { win, sent, pageChanged } = setUp(first.reply, Promise.resolve(new Response("page")));
    pageChanged();
    const older = win.fetch("/budget?month=2026-10", PAGE);
    win.location.href = "https://app.example/budget?view=combined";
    first.lose(LOST);

    expect(await (await older).text()).toBe("page");
    expect(sent).toHaveBeenCalledTimes(2);
  });

  it("waits longer between tries, up to 3 seconds", async () => {
    const lost = Array.from({ length: 7 }, () => answer());
    const { win, waits, pageChanged } = setUp(...lost.map(({ reply }) => reply));
    pageChanged();
    const older = win.fetch("/accounts?account=a", PAGE);
    pageChanged();
    for (const { lose } of lost) lose(LOST);

    expect(await settled(older)).toBe(false);
    expect(waits).toEqual([250, 500, 1000, 2000, 3000, 3000, 3000]);
  });

  it("counts as lost when its reply is cut off partway", async () => {
    const latest = setUp(Promise.resolve(cutOff()));
    latest.pageChanged();
    await expect(latest.win.fetch("/accounts", PAGE)).rejects.toBe(LOST);

    const first = answer();
    const older = setUp(first.reply, Promise.resolve(new Response("whole")));
    older.pageChanged();
    const asked = older.win.fetch("/accounts", PAGE);
    older.pageChanged();
    first.give(cutOff());
    expect(await (await asked).text()).toBe("whole");
  });
});

describe("a page request that's answered", () => {
  it("gives Next the reply it reads: address, status, headers and body", async () => {
    const reply = new Response("page", { status: 201, headers: { vary: "rsc" } });
    Object.defineProperties(reply, {
      url: { value: "https://app.example/accounts?_rsc=1" },
      redirected: { value: true },
    });
    const { win, pageChanged } = setUp(Promise.resolve(reply));
    pageChanged();
    const given = await win.fetch("/accounts", PAGE);

    expect(given.url).toBe("https://app.example/accounts?_rsc=1");
    expect([given.status, given.ok, given.redirected]).toEqual([201, true, true]);
    expect(given.headers.get("vary")).toBe("rsc");
    expect(given.body).toBeInstanceOf(ReadableStream);
    expect(await given.text()).toBe("page");
  });

  it("can have no body", async () => {
    const { win } = setUp(Promise.resolve(new Response(null, { status: 204 })));
    const given = await win.fetch("/accounts", PAGE);

    expect([given.status, given.body]).toEqual([204, null]);
  });

  it("isn't asked for again when the server refuses it", async () => {
    const first = answer();
    const { win, sent, pageChanged } = setUp(first.reply);
    pageChanged();
    const older = win.fetch("/accounts", PAGE);
    pageChanged();
    first.give(new Response("no", { status: 500 }));

    expect((await older).status).toBe(500);
    expect(sent).toHaveBeenCalledTimes(1);
  });
});

describe("every other request", () => {
  it.each([
    ["a page fetched ahead", AHEAD],
    ["a save", { method: "POST", headers: { "next-action": "x" } }],
    ["a request with no headers", undefined],
  ])("goes through as it was, once: %s", async (_name, init) => {
    const reply = new Response("reply");
    const { win, sent, pageChanged } = setUp(Promise.resolve(reply));
    const asked = win.fetch("/accounts", init);
    pageChanged();

    expect(await asked).toBe(reply);
    expect(sent.mock.calls).toEqual([["/accounts", init]]);
  });

  it("still fails as it did, so a lost save is never sent twice", async () => {
    const first = answer();
    const { win, sent, pageChanged } = setUp(first.reply);
    const save = win.fetch("/accounts", { method: "POST", headers: { "next-action": "x" } });
    pageChanged();
    first.lose(LOST);

    await expect(save).rejects.toBe(LOST);
    expect(sent).toHaveBeenCalledTimes(1);
  });

  it("stops when its caller cancels it", async () => {
    const first = answer();
    const { win, sent, pageChanged } = setUp(first.reply);
    const caller = new AbortController();
    const asked = win.fetch("/accounts", { ...PAGE, signal: caller.signal });
    pageChanged();
    caller.abort();
    first.lose(LOST);

    await expect(asked).rejects.toBe(LOST);
    expect(sent).toHaveBeenCalledTimes(1);
  });
});
