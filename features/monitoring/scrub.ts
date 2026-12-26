import type { createTransport, Event, Exception, StackFrame } from "@sentry/nextjs";
import { isCodeOf } from "./errorCode";
import { knownRoute, OTHER } from "./routes";

/**
 * The allowlist for error reports. A report is built again from the fields
 * named here, so a field nobody listed, including one a later SDK adds, is gone.
 * Every value is checked too, because an error's name, a function's name or a
 * file can all hold text from a bank row. See docs/adr/0015.
 */

export type Transport = ReturnType<typeof createTransport>;
export type Envelope = Parameters<Transport["send"]>[0];

const EVENT_ID = /^[0-9a-f]{32}$/;
const DEBUG_ID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const COMMIT = /^[0-9a-f]{40}$/;
const SENT_AT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;
const SDK_NAME = /^sentry\.javascript\.[a-z-]{1,30}$/;
const SDK_VERSION = /^\d{1,3}\.\d{1,3}\.\d{1,3}(?:-[a-z]{1,10}\.\d{1,3})?$/;

const ERROR_CLASS = /^[A-Za-z_$][\w$.]{0,59}$/;
const FUNCTION_NAME = /^(?:(?:async|new) )?[A-Za-z_$][\w$]*(?:\.(?:[A-Za-z_$][\w$]*|<anonymous>))*(?: \[as [A-Za-z_$][\w$]*\])?$/;
const LONGEST_FUNCTION_NAME = 100;
/** An account's last four digits, or more, in what should be a name in code. */
const ACCOUNT_DIGITS = /\d{4}/;

/** One of the app's built files, from its build folder on. No query or fragment. */
const BUILT_FILE = /^(?:[^?#]*\/)?((?:\.next\/(?:dev\/)?server|_next\/static)\/[\w.@~+()[\]/-]+\.[cm]?js)$/;

/**
 * Text the SDK could read as a frame in a built file, encoded or not. Its parser
 * drops "(error: " and joins what's around it.
 */
const COULD_NAME_A_BUILT_FILE = /next\/|%[0-9a-f]{2}|\(error: /i;

type Fields = Record<string, unknown>;

function fieldsOf(value: unknown): Fields {
  return typeof value === "object" && value !== null ? (value as Fields) : {};
}

function listOf(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function matching(value: unknown, shape: RegExp): string | undefined {
  return typeof value === "string" && shape.test(value) ? value : undefined;
}

function nameInCode(value: unknown, shape: RegExp): string | undefined {
  const name = matching(value, shape);
  return name === undefined || ACCOUNT_DIGITS.test(name) ? undefined : name;
}

function builtFile(file: unknown): string | undefined {
  return typeof file === "string" ? BUILT_FILE.exec(file)?.[1] : undefined;
}

function position(value: unknown): number | undefined {
  return Number.isSafeInteger(value) && (value as number) > 0 ? (value as number) : undefined;
}

/**
 * A frame in any other file keeps nothing, not even its line. The SDK reads
 * frames from the stack's text, which starts with the message, so a line such
 * as "at REWE Berlin:12:50" comes out as a frame too.
 */
function cleanFrame(frame: unknown): StackFrame {
  const { filename, function: name, lineno, colno } = fieldsOf(frame);
  const file = builtFile(filename);
  if (file === undefined) return { filename: OTHER };

  const functionName = nameInCode(name, FUNCTION_NAME);
  return {
    filename: file,
    function: functionName && functionName.length <= LONGEST_FUNCTION_NAME ? functionName : undefined,
    lineno: position(lineno),
    colno: position(colno),
  };
}

function cleanException(exception: unknown): Exception {
  const { type, value, stacktrace } = fieldsOf(exception);
  const errorClass = nameInCode(type, ERROR_CLASS) ?? "Error";

  // The message itself never leaves. It's read here, with the name before it,
  // only to tell whether one of the frames could be a line of them.
  const frames = listOf(fieldsOf(stacktrace).frames);
  const textHasFrames = [type, value].some((text) => matching(text, COULD_NAME_A_BUILT_FILE));
  if (frames.length === 0 || textHasFrames) return { type: errorClass };

  return { type: errorClass, stacktrace: { frames: frames.map(cleanFrame) } };
}

/** The app's own code, if the error it's on is a class that has it. */
function cleanTags(tags: unknown, exceptions: readonly Exception[]): Event["tags"] {
  const { code } = fieldsOf(tags);
  return exceptions.some(({ type }) => isCodeOf(type, code)) ? { code: code as string } : undefined;
}

/** The IDs that match a built file to its source map, for readable stack traces. */
function cleanDebugMeta(debugMeta: unknown): Event["debug_meta"] {
  const images = listOf(fieldsOf(debugMeta).images).flatMap((image) => {
    const { type, code_file, debug_id } = fieldsOf(image);
    const file = builtFile(code_file);
    const id = matching(debug_id, DEBUG_ID);
    if (type !== "sourcemap" || file === undefined || id === undefined) return [];
    return [{ type: "sourcemap" as const, code_file: file, debug_id: id }];
  });
  return images.length > 0 ? { images } : undefined;
}

function cleanSdk(sdk: unknown): { name?: string; version?: string } {
  const { name, version } = fieldsOf(sdk);
  return { name: matching(name, SDK_NAME), version: matching(version, SDK_VERSION) };
}

/** Null for anything that isn't a report of an error. */
function cleanEvent(payload: unknown): Event | null {
  const event = fieldsOf(payload);
  const id = matching(event.event_id, EVENT_ID);
  const exceptions = listOf(fieldsOf(event.exception).values).map(cleanException);
  if (id === undefined || exceptions.length === 0) return null;

  return {
    event_id: id,
    timestamp: Number.isFinite(event.timestamp) ? (event.timestamp as number) : undefined,
    platform: event.platform === "node" ? "node" : "javascript",
    release: matching(event.release, COMMIT),
    environment: "production",
    transaction: knownRoute(event.transaction),
    tags: cleanTags(event.tags, exceptions),
    exception: { values: exceptions },
    debug_meta: cleanDebugMeta(event.debug_meta),
    // Without this setting Sentry works out an IP address for itself.
    sdk: { ...cleanSdk(event.sdk), settings: { infer_ip: "never" } },
  };
}

/**
 * The only thing that may be sent: one error report, rebuilt, in a new wrapper.
 * Null when there's no error in it, and then nothing is sent at all.
 */
export function scrubEnvelope([header, items]: Envelope): Envelope | null {
  for (const [{ type }, payload] of items) {
    const event = type === "event" ? cleanEvent(payload) : null;
    if (event === null) continue;

    const { sent_at, sdk } = fieldsOf(header);
    return [
      {
        event_id: event.event_id as string,
        sent_at: matching(sent_at, SENT_AT) ?? new Date().toISOString(),
        sdk: cleanSdk(sdk),
      },
      [[{ type: "event" }, event]],
    ];
  }
  return null;
}
