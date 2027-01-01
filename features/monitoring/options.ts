import type { BrowserOptions, ErrorEvent } from "@sentry/nextjs";
import { errorCode } from "./errorCode";
import { scrubEnvelope, type Transport } from "./scrub";

type DataCollection = NonNullable<BrowserOptions["dataCollection"]>;

/** Every kind of data, so one a later SDK adds fails the type check until it's listed. */
type ExhaustiveDataCollection = {
  [Kind in keyof DataCollection]-?: Required<NonNullable<DataCollection[Kind]>>;
};

/** The SDK collects each of these unless it's turned off. */
const COLLECT_NOTHING = {
  userInfo: false,
  cookies: false,
  httpHeaders: { request: false, response: false },
  httpBodies: [],
  urlQueryParams: false,
  graphQL: { document: false, variables: false },
  genAI: { inputs: false, outputs: false },
  mcp: { inputs: false, outputs: false },
  databaseQueryData: false,
  queues: false,
  stackFrameVariables: false,
  frameContextLines: 0,
} satisfies ExhaustiveDataCollection;

/**
 * Scrubs each report at the last step before the network. The SDK adds fields
 * after beforeSend, and its reports of its own failures skip beforeSend.
 */
function scrubbed<Options>(makeTransport: (options: Options) => Transport) {
  return (options: Options): Transport => {
    const transport = makeTransport(options);
    return {
      flush: (timeout) => transport.flush(timeout),
      // The SDK catches a throw here, so a report that can't be scrubbed isn't sent.
      send: async (envelope) => {
        const clean = scrubEnvelope(envelope);
        return clean === null ? {} : transport.send(clean);
      },
    };
  };
}

/**
 * What the server and the browser share: errors only, nothing collected, and
 * every report scrubbed. `routeOf` finds the route the error happened on, and gets
 * what was thrown too.
 */
export function reportOptions<Options>(
  key: string,
  makeTransport: (options: Options) => Transport,
  routeOf: (event: ErrorEvent, thrown: unknown) => string,
) {
  return {
    dsn: key,
    environment: "production",
    dataCollection: COLLECT_NOTHING,
    defaultIntegrations: false as const,
    maxBreadcrumbs: 0,
    beforeBreadcrumb: () => null,
    beforeSendLog: () => null,
    beforeSendMetric: () => null,
    sendClientReports: false,
    enhanceFetchErrorMessages: false as const,
    tracePropagationTargets: [],
    // Only adds the two values the SDK doesn't. The transport scrubs.
    beforeSend: (event: ErrorEvent, hint: { originalException?: unknown }): ErrorEvent => ({
      ...event,
      transaction: routeOf(event, hint.originalException),
      tags: { code: errorCode(hint.originalException) },
    }),
    transport: scrubbed(makeTransport),
  };
}
