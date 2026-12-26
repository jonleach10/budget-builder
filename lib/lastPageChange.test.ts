import { describe, expect, it, vi } from "vitest";
import { keepLastPageChange } from "./lastPageChange";

const HERE = "https://app.example/accounts";
const FIRST = "https://app.example/accounts?account=a";
const SECOND = "https://app.example/accounts?account=b";

/** The headers Next's router sends for a page. A page fetched ahead in full has the same. */
const PAGE = { headers: { rsc: "1", "next-router-state-tree": "x" } };
const SAVE = { method: "POST", headers: { "next-action": "x" } };

const LOST = new TypeError("Load failed");

/** A window whose requests the test answers or loses by hand, in the order they were sent. */
function setUp() {
  const replies: { give: (reply: Response) => void; lose: () => void }[] = [];
  const send = vi.fn<typeof fetch>(
    () =>
      new Promise((resolve, reject) => {
        replies.push({ give: resolve, lose: () => reject(LOST) });
      }),
  );
  const loads: string[] = [];
  const win = {
    fetch: send as typeof fetch,
    history: { state: {} as unknown },
    location: {
      href: HERE,
      assign: (url: string) => void loads.push(`assign ${url}`),
      replace: (url: string) => void loads.push(`replace ${url}`),
    },
  };
  const wait = vi.fn(async () => {});
  const chosen = keepLastPageChange(win, wait);
  /** Shows an address, as a page change or a tab does: the browser gives it a state of its own. */
  const show = (url: string) => {
    win.location.href = url;
    win.history.state = {};
  };
  return { win, send, replies, loads, wait, chosen, show };
}

/** What has become of a request, once everything already due has run. */
async function stateOf(request: Promise<Response>): Promise<"waits" | "answered" | "failed"> {
  let state: "waits" | "answered" | "failed" = "waits";
  request.then(
    () => (state = "answered"),
    () => (state = "failed"),
  );
  await new Promise((resolve) => setTimeout(resolve, 0));
  return state;
}

describe("a page request lost while a choice waits for its page", () => {
  it("loads that choice in full, once, whichever request was lost", async () => {
    const { win, replies, loads, chosen } = setUp();
    chosen(FIRST, "push");
    const first = win.fetch(FIRST, PAGE);
    chosen(SECOND, "push");
    const second = win.fetch(SECOND, PAGE);

    replies[1].lose();
    expect(await stateOf(second)).toBe("waits");
    expect(loads).toEqual([`assign ${SECOND}`]);

    // Safari cancels the other request as the full load starts.
    replies[0].lose();
    expect(await stateOf(first)).toBe("waits");
    expect(loads).toEqual([`assign ${SECOND}`]);
  });

  it("loads the second choice when it's the first one's request that's lost", async () => {
    const { win, replies, loads, chosen } = setUp();
    chosen(FIRST, "push");
    const first = win.fetch(FIRST, PAGE);
    chosen(SECOND, "push");
    replies[0].lose();

    expect(await stateOf(first)).toBe("waits");
    expect(loads).toEqual([`assign ${SECOND}`]);
  });

  it("loads a page in full when it was still being fetched ahead as it was chosen", async () => {
    const { win, replies, loads, chosen } = setUp();
    const ahead = win.fetch(FIRST, PAGE);
    chosen(FIRST, "push");
    replies[0].lose();

    expect(await stateOf(ahead)).toBe("waits");
    expect(loads).toEqual([`assign ${FIRST}`]);
  });

  it("loads the choice in full when a reply is cut off partway", async () => {
    const { win, replies, loads, chosen } = setUp();
    chosen(FIRST, "push");
    const first = win.fetch(FIRST, PAGE);
    chosen(SECOND, "push");
    let pulls = 0;
    const cutOff = new ReadableStream({
      pull(controller) {
        pulls += 1;
        if (pulls === 1) controller.enqueue(new TextEncoder().encode("half"));
        else controller.error(LOST);
      },
    });
    replies[0].give(new Response(cutOff));

    expect(await stateOf(first)).toBe("waits");
    expect(loads).toEqual([`assign ${SECOND}`]);
  });

  it("loads the choice in full when the server refuses its page", async () => {
    const { win, replies, loads, chosen } = setUp();
    const ahead = win.fetch(FIRST, PAGE);
    chosen(FIRST, "push");
    replies[0].give(new Response("no", { status: 503 }));

    expect(await stateOf(ahead)).toBe("waits");
    expect(loads).toEqual([`assign ${FIRST}`]);
  });

  it("adds no history entry for a choice that replaces the page", async () => {
    const { win, replies, loads, chosen } = setUp();
    chosen("/setup/accounts", "replace");
    void win.fetch("/setup/accounts", PAGE);
    replies[0].lose();
    await vi.waitFor(() => expect(loads).toEqual(["replace https://app.example/setup/accounts"]));
  });

  it("follows a third choice made while the second loads in full", async () => {
    const { win, replies, loads, chosen } = setUp();
    chosen(FIRST, "push");
    void win.fetch(FIRST, PAGE);
    replies[0].lose();
    await vi.waitFor(() => expect(loads).toHaveLength(1));

    chosen(SECOND, "push");
    void win.fetch(SECOND, PAGE);
    replies[1].lose();
    await vi.waitFor(() => expect(loads).toEqual([`assign ${FIRST}`, `assign ${SECOND}`]));
  });
});

describe("an older page request lost once a newer page shows", () => {
  it.each([
    ["the next choice", (window: ReturnType<typeof setUp>) => {
      window.chosen(SECOND, "push");
      window.show(SECOND);
    }],
    ["the page they started on, chosen again", (window: ReturnType<typeof setUp>) => {
      window.chosen(HERE, "push");
    }],
    ["a view chosen in place, which Next doesn't announce", (window: ReturnType<typeof setUp>) => {
      window.show(`${HERE}?view=combined`);
    }],
    ["the page before, with Back", (window: ReturnType<typeof setUp>) => {
      window.show(SECOND);
      window.chosen(SECOND, "traverse");
    }],
  ])("is asked for again, and leaves the page alone: %s", async (_name, showNewer) => {
    const window = setUp();
    window.chosen(FIRST, "push");
    const first = window.win.fetch(FIRST, PAGE);
    showNewer(window);
    window.replies[0].lose();

    expect(await stateOf(first)).toBe("waits");
    expect(window.loads).toEqual([]);
    expect(window.wait).toHaveBeenCalledTimes(1);
    expect(window.send.mock.calls).toEqual([[FIRST, PAGE], [FIRST, PAGE]]);

    window.replies[1].give(new Response("page"));
    expect(await (await first).text()).toBe("page");
  });

  it("is asked for again at once when a new choice starts, not after the pause", async () => {
    const { win, send, replies, loads, wait, chosen, show } = setUp();
    wait.mockImplementation(() => new Promise(() => {}));
    const ahead = win.fetch(FIRST, PAGE);
    chosen(SECOND, "push");
    show(SECOND);
    replies[0].lose();
    expect(await stateOf(ahead)).toBe("waits");
    expect(send).toHaveBeenCalledTimes(1);

    chosen(FIRST, "push");
    expect(await stateOf(ahead)).toBe("waits");
    expect(send).toHaveBeenCalledTimes(2);
    replies[1].give(new Response("page"));
    expect(await (await ahead).text()).toBe("page");
    expect(loads).toEqual([]);
  });
});

describe("a choice whose page has shown", () => {
  it("never loads again, even once the address it was made from comes back", async () => {
    const { win, replies, loads, chosen, show } = setUp();
    chosen(SECOND, "push");
    show(SECOND);
    // A tab, a view or a filter changes the address in place, and Next doesn't announce it.
    show(HERE);
    const ahead = win.fetch(FIRST, PAGE);
    replies[0].lose();

    await expect(ahead).rejects.toBe(LOST);
    expect(loads).toEqual([]);
  });
});

describe("everything else goes through as it was", () => {
  it("fails a page fetched ahead that nobody chose, so Next asks again on a click", async () => {
    const { win, replies, loads } = setUp();
    const ahead = win.fetch(FIRST, PAGE);
    replies[0].lose();

    await expect(ahead).rejects.toBe(LOST);
    expect(loads).toEqual([]);
  });

  it("gives Next everything it reads from a page's reply", async () => {
    const { win, replies, chosen } = setUp();
    chosen(FIRST, "push");
    const first = win.fetch(FIRST, PAGE);
    const reply = new Response("page", { status: 201, headers: { vary: "rsc" } });
    Object.defineProperties(reply, { url: { value: SECOND }, redirected: { value: true } });
    replies[0].give(reply);

    const given = await first;
    expect([given.url, given.redirected, given.status, given.ok]).toEqual([SECOND, true, 201, true]);
    expect(given.headers.get("vary")).toBe("rsc");
    expect(await given.text()).toBe("page");
  });

  it("gives Next a refused reply when no choice waits for it", async () => {
    const { win, replies, loads } = setUp();
    const ahead = win.fetch(FIRST, PAGE);
    replies[0].give(new Response(null, { status: 503 }));

    expect([(await ahead).status, (await ahead).body]).toEqual([503, null]);
    expect(loads).toEqual([]);
  });

  it("gives a save's reply as it is", async () => {
    const { win, replies } = setUp();
    const save = win.fetch(HERE, SAVE);
    const reply = new Response("saved");
    replies[0].give(reply);

    expect(await save).toBe(reply);
  });

  it("fails a lost save at once, even while a choice waits, and never sends it again", async () => {
    const { win, send, replies, loads, chosen } = setUp();
    const save = win.fetch(HERE, SAVE);
    chosen(FIRST, "push");
    replies[0].lose();

    await expect(save).rejects.toBe(LOST);
    expect(send.mock.calls).toEqual([[HERE, SAVE]]);
    expect(loads).toEqual([]);
  });

  it("fails a request its caller cancelled", async () => {
    const { win, replies, loads, chosen } = setUp();
    const caller = new AbortController();
    const asked = win.fetch(FIRST, { ...PAGE, signal: caller.signal });
    chosen(FIRST, "push");
    caller.abort();
    replies[0].lose();

    await expect(asked).rejects.toBe(LOST);
    expect(loads).toEqual([]);
  });
});
