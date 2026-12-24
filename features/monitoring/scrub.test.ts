import { describe, expect, it } from "vitest";
import { scrubEnvelope, type Envelope } from "./scrub";

const EVENT_ID = "0123456789abcdef0123456789abcdef";
const COMMIT = "a1b2c3d4e5f60718293a4b5c6d7e8f9001122334";
const DEBUG_ID = "6f1c2d3e-4a5b-4c6d-8e7f-90a1b2c3d4e5";

/** An event with every field an SDK could fill, each with made-up private text. */
function fullEvent(): Record<string, unknown> {
  return {
    event_id: EVENT_ID,
    timestamp: 1798113600.5,
    platform: "node",
    level: "error",
    message: "SAMPLE REWE 12.50",
    logentry: { message: "SAMPLE %s", params: ["DE00123456780000001111"] },
    server_name: "sample-mac.local",
    logger: "SAMPLE",
    release: COMMIT,
    dist: "SAMPLE",
    environment: "SAMPLE",
    transaction: "/transactions",
    transaction_info: { source: "url" },
    modules: { SAMPLE: "1.0.0" },
    fingerprint: ["SAMPLE REWE"],
    request: {
      url: "https://example.com/transactions?month=2026-10",
      query_string: "month=2026-10",
      headers: { cookie: "session=SAMPLE" },
      cookies: { session: "SAMPLE" },
      data: "SAMPLE REWE",
      env: { REMOTE_ADDR: "192.0.2.1" },
    },
    exception: {
      values: [
        {
          type: "BudgetError",
          value: "SAMPLE REWE 12.50",
          module: "SAMPLE",
          thread_id: "SAMPLE",
          mechanism: { type: "SAMPLE", handled: false, data: { row: "SAMPLE" } },
          stacktrace: {
            frames: [
              {
                filename: "/var/task/.next/server/chunks/ssr/[root-of-the-server]__0als6oxxivfr3._.js",
                abs_path: "/var/task/SAMPLE",
                function: "loadBudget",
                module: "SAMPLE",
                lineno: 12,
                colno: 3456,
                in_app: true,
                context_line: "const row = 'SAMPLE REWE'",
                pre_context: ["SAMPLE"],
                post_context: ["SAMPLE"],
                vars: { row: "SAMPLE REWE" },
                module_metadata: { SAMPLE: true },
              },
            ],
          },
        },
      ],
    },
    breadcrumbs: [{ message: "SAMPLE REWE" }],
    contexts: { nextjs: { request_path: "/transactions?month=2026-10" }, trace: { trace_id: "SAMPLE" } },
    tags: { code: "invalid-month", row: "SAMPLE REWE" },
    extra: { row: "SAMPLE REWE" },
    user: { id: "SAMPLE", email: "sample@example.com", ip_address: "192.0.2.1" },
    spans: [{ description: "SAMPLE" }],
    measurements: { SAMPLE: { value: 12.5, unit: "eur" } },
    threads: { values: [{ name: "SAMPLE" }] },
    debug_meta: {
      images: [
        {
          type: "sourcemap",
          code_file: "/var/task/.next/server/chunks/ssr/[root-of-the-server]__0als6oxxivfr3._.js",
          debug_id: DEBUG_ID,
          debug_file: "SAMPLE",
        },
      ],
    },
    sdk: {
      name: "sentry.javascript.nextjs",
      version: "11.25.0",
      integrations: ["SAMPLE"],
      packages: [{ name: "SAMPLE", version: "1" }],
      settings: { infer_ip: "auto" },
    },
    a_field_a_later_sdk_adds: "SAMPLE REWE",
  };
}

function envelope(event: unknown, type = "event"): Envelope {
  return [
    {
      event_id: EVENT_ID,
      sent_at: "2026-12-24T12:00:00.000Z",
      sdk: { name: "sentry.javascript.nextjs", version: "11.25.0", packages: ["SAMPLE"] },
      dsn: "https://SAMPLE@example.com/1",
      trace: { trace_id: "SAMPLE", transaction: "SAMPLE" },
    },
    [[{ type, filename: "SAMPLE.csv", SAMPLE: true }, event]],
  ] as unknown as Envelope;
}

/** The scrubbed event as it's sent, so a field left undefined is a field left out. */
function sentEvent(event: unknown) {
  const clean = scrubEnvelope(envelope(event));
  return clean === null ? null : JSON.parse(JSON.stringify(clean[1][0][1]));
}

/** The one exception of a report whose exception has these fields. */
function sentException(exception: Record<string, unknown>) {
  return sentEvent({ event_id: EVENT_ID, exception: { values: [exception] } }).exception.values[0];
}

function sentFrame(frame: Record<string, unknown>) {
  return sentException({ type: "Error", stacktrace: { frames: [frame] } }).stacktrace.frames[0];
}

describe("scrubEnvelope", () => {
  it("rebuilds a report from the allowed fields and nothing else", () => {
    const clean = JSON.parse(JSON.stringify(scrubEnvelope(envelope(fullEvent()))));

    expect(clean).toEqual([
      {
        event_id: EVENT_ID,
        sent_at: "2026-12-24T12:00:00.000Z",
        sdk: { name: "sentry.javascript.nextjs", version: "11.25.0" },
      },
      [
        [
          { type: "event" },
          {
            event_id: EVENT_ID,
            timestamp: 1798113600.5,
            platform: "node",
            release: COMMIT,
            environment: "production",
            transaction: "/transactions",
            tags: { code: "invalid-month" },
            exception: {
              values: [
                {
                  type: "BudgetError",
                  stacktrace: {
                    frames: [
                      {
                        filename: ".next/server/chunks/ssr/[root-of-the-server]__0als6oxxivfr3._.js",
                        function: "loadBudget",
                        lineno: 12,
                        colno: 3456,
                      },
                    ],
                  },
                },
              ],
            },
            debug_meta: {
              images: [
                {
                  type: "sourcemap",
                  code_file: ".next/server/chunks/ssr/[root-of-the-server]__0als6oxxivfr3._.js",
                  debug_id: DEBUG_ID,
                },
              ],
            },
            sdk: {
              name: "sentry.javascript.nextjs",
              version: "11.25.0",
              settings: { infer_ip: "never" },
            },
          },
        ],
      ],
    ]);
    expect(JSON.stringify(clean)).not.toContain("SAMPLE");
  });

  it.each([
    "attachment",
    "check_in",
    "client_report",
    "feedback",
    "log",
    "metric",
    "profile",
    "profile_chunk",
    "raw_security",
    "replay_event",
    "replay_recording",
    "session",
    "sessions",
    "span",
    "trace_metric",
    "transaction",
    "user_report",
    "a_type_a_later_sdk_adds",
  ])("drops a %s, even one shaped like an error", (type) => {
    expect(scrubEnvelope(envelope(fullEvent(), type))).toBeNull();
  });

  it("sends the error alone when something is attached to it", () => {
    const [header, items] = envelope(fullEvent());
    const attached = [header, [[{ type: "attachment" }, "SAMPLE"], ...items]] as unknown as Envelope;

    expect(scrubEnvelope(attached)?.[1]).toHaveLength(1);
    expect(JSON.stringify(scrubEnvelope(attached))).not.toContain("SAMPLE");
  });

  it.each([
    ["a message", { event_id: EVENT_ID, message: "SAMPLE REWE" }],
    ["an empty list of errors", { event_id: EVENT_ID, exception: { values: [] } }],
    ["errors that aren't a list", { event_id: EVENT_ID, exception: { values: "SAMPLE" } }],
    ["no event ID", { exception: { values: [{ type: "Error" }] } }],
    ["an event ID that isn't one", { event_id: "SAMPLE REWE", exception: { values: [{ type: "Error" }] } }],
    ["text", "SAMPLE REWE"],
    ["nothing", null],
  ])("drops a report with %s", (_name, event) => {
    expect(scrubEnvelope(envelope(event))).toBeNull();
  });

  it("always tells Sentry not to work out an IP address", () => {
    const event = { event_id: EVENT_ID, exception: { values: [{ type: "Error" }] } };

    expect(sentEvent(event).sdk).toEqual({ settings: { infer_ip: "never" } });
  });
});

describe("the error's class", () => {
  it.each(["TypeError", "ReadRowsError", "WebAssembly.Exception", "_Error$1"])("keeps %s", (type) => {
    expect(sentException({ type }).type).toBe(type);
  });

  it.each([
    ["words", "SAMPLE REWE"],
    ["an email", "sample@example.com"],
    ["an amount", "12.50"],
    ["an account number", "DE00123456780000001111"],
    ["account digits after a word", "Card1111"],
    ["a class and a message", "Error: SAMPLE"],
    ["two lines", "Error\nSAMPLE"],
    ["more than 60 characters", "E".repeat(61)],
    ["no text", ""],
    ["an object", { SAMPLE: true }],
    ["nothing", undefined],
  ])("turns %s into Error", (_name, type) => {
    expect(sentException({ type }).type).toBe("Error");
  });
});

describe("the app's error code", () => {
  const tagsSent = (type: string, tags: unknown) =>
    sentEvent({ event_id: EVENT_ID, tags, exception: { values: [{ type }] } }).tags;

  it("is kept when the error's class has it", () => {
    expect(tagsSent("FxError", { code: "no-rate" })).toEqual({ code: "no-rate" });
  });

  it.each([
    ["a code the class doesn't have", "FxError", { code: "SAMPLE REWE" }],
    ["a code on another class", "Error", { code: "no-rate" }],
    ["another tag", "FxError", { row: "SAMPLE REWE" }],
    ["no tags", "FxError", undefined],
  ])("is left out for %s", (_name, type, tags) => {
    expect(tagsSent(type, tags)).toBeUndefined();
  });
});

describe("stack frames", () => {
  const SCRIPT = "_next/static/chunks/095313cz22zjz.js";

  it.each([
    ["a script in the browser", `https://example.com/${SCRIPT}`, SCRIPT],
    ["a server file on Vercel", "/var/task/.next/server/chunks/ssr/_0-qxyj._.js", ".next/server/chunks/ssr/_0-qxyj._.js"],
    ["a server file from the SDK", "app:///.next/server/app/(app)/page.js", ".next/server/app/(app)/page.js"],
  ])("cuts %s to start at the build folder", (_name, filename, file) => {
    expect(sentFrame({ filename, function: "a", lineno: 1, colno: 2 })).toEqual({
      filename: file,
      function: "a",
      lineno: 1,
      colno: 2,
    });
  });

  // A browser can give the page's full address as a script's "file", and a
  // line of a message can read as a frame, so nothing else in it is trusted.
  it.each([
    ["the page's address", "https://example.com/transactions?month=2026-10"],
    ["a script with a query", `https://example.com/${SCRIPT}?row=SAMPLE`],
    ["a script with a fragment", `https://example.com/${SCRIPT}#SAMPLE`],
    ["a query that holds a script", `https://example.com/?a=/${SCRIPT}`],
    ["a bank file", "/Users/sample/Chase1111_Activity_20261031.csv"],
    ["a bank file in the build folder", "_next/static/Chase1111_Activity_20261031.csv"],
    ["a build path with spaces", "_next/static/SAMPLE REWE/a.js"],
    ["another folder", "/Users/sample/node_modules/a.js"],
    ["words", "SAMPLE REWE"],
    ["an object", { SAMPLE: true }],
    ["nothing", undefined],
  ])("keeps only other for %s", (_name, filename) => {
    expect(sentFrame({ filename, function: "SAMPLE", lineno: 12, colno: 50 })).toEqual({ filename: "other" });
  });

  it.each(["loadBudget", "async loadBudget", "new Budget", "Object.<anonymous>", "a.b [as c]", "$$ACTION_0"])(
    "keeps the function name %s",
    (name) => {
      expect(sentFrame({ filename: SCRIPT, function: name })).toEqual({ filename: SCRIPT, function: name });
    },
  );

  it.each([
    ["words", "SAMPLE REWE"],
    ["an email", "sample@example.com"],
    ["an amount", "12.50"],
    ["account digits", "Card1111"],
    ["an address", "https://example.com/?a=1"],
    ["more than 100 characters", "a".repeat(101)],
    ["an object", { SAMPLE: true }],
  ])("leaves out a function named with %s", (_name, name) => {
    expect(sentFrame({ filename: SCRIPT, function: name, lineno: 1 })).toEqual({ filename: SCRIPT, lineno: 1 });
  });

  it.each([12.5, -1, 0, "12", NaN, { SAMPLE: true }])("leaves out a line or column of %s", (value) => {
    expect(sentFrame({ filename: SCRIPT, lineno: value, colno: value })).toEqual({ filename: SCRIPT });
  });

  // The SDK reads the stack's text, and the message is part of that text. Only
  // a message that names a build file can make a frame that looks like the app's.
  it.each([
    "Row failed\n    at SAMPLE (/_next/static/chunks/a.js:12:50)",
    "Row failed\n    at SAMPLE (/.next/server/a.js:12:50)",
    "Row failed\n    at SAMPLE (/%5Fnext/static/a.js:12:50)",
    "Row failed\n    at SAMPLE (/_%6Eext/static/a.js:12:50)",
  ])("leaves out every frame when the message could have made one: %j", (value) => {
    const frames = [{ filename: "/_next/static/chunks/a.js", function: "SAMPLE", lineno: 12, colno: 50 }];

    expect(sentException({ type: "Error", value, stacktrace: { frames } })).toEqual({ type: "Error" });
    // The error's name comes before the message in that text.
    expect(sentException({ type: value, stacktrace: { frames } })).toEqual({ type: "Error" });
  });

  it.each([["SAMPLE"], [null], [{ frames: "SAMPLE" }]])("leaves out a stack that isn't one: %j", (stacktrace) => {
    expect(sentException({ type: "Error", stacktrace })).toEqual({ type: "Error" });
  });
});

describe("the rest of a report", () => {
  const withField = (fields: Record<string, unknown>) =>
    sentEvent({ event_id: EVENT_ID, exception: { values: [{ type: "Error" }] }, ...fields });

  it.each([
    ["words", "SAMPLE REWE"],
    ["a short commit", "a1b2c3d"],
    ["41 characters", `${COMMIT}0`],
    ["nothing", undefined],
  ])("leaves out a release that is %s", (_name, release) => {
    expect(withField({ release })).not.toHaveProperty("release");
  });

  it("names any other route other", () => {
    expect(withField({ transaction: "GET /transactions?month=2026-10" }).transaction).toBe("other");
    expect(withField({}).transaction).toBe("other");
  });

  it("names any other platform javascript", () => {
    expect(withField({ platform: "SAMPLE" }).platform).toBe("javascript");
  });

  it("leaves out a time that isn't a number", () => {
    expect(withField({ timestamp: "SAMPLE" })).not.toHaveProperty("timestamp");
  });

  it("leaves out an SDK name and version of another shape", () => {
    expect(withField({ sdk: { name: "SAMPLE REWE", version: "12.50 EUR" } }).sdk).toEqual({
      settings: { infer_ip: "never" },
    });
  });

  it.each([
    ["another kind of file", { type: "wasm", code_file: "/_next/static/a.js", debug_id: DEBUG_ID }],
    ["a file outside the build", { type: "sourcemap", code_file: "/SAMPLE.csv", debug_id: DEBUG_ID }],
    ["a debug ID that isn't one", { type: "sourcemap", code_file: "/_next/static/a.js", debug_id: "SAMPLE" }],
    ["text", "SAMPLE"],
  ])("leaves out a debug ID for %s", (_name, image) => {
    expect(withField({ debug_meta: { images: [image] } })).not.toHaveProperty("debug_meta");
  });
});
