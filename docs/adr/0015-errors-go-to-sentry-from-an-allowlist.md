# Errors go to Sentry, rebuilt from an allowlist

Decided: 2026-12-24

A crash in the live app is invisible unless something reports it. So crashes nobody caught, on the server and in the browser, are sent to Sentry, an outside service. [ADR 0007](0007-no-transaction-data-to-ai-or-analytics.md) keeps transaction data away from outside services, and a report can't be taken back once it's sent. So a report isn't cleaned, it's built again from a short list of allowed fields, and anything not on the list is gone, including fields a later version of Sentry's SDK adds.

The list is in [scrub.ts](../../features/monitoring/scrub.ts): the error's class, the app's own error code, stack frames in the app's built files (file, line, column and function), the route pattern, the commit, `production`, the SDK's name and version, and what Sentry needs to file a report (an ID, the time, the platform, and random IDs for the app's own files). It also carries one setting that tells Sentry not to work out an IP address. Each value's shape is checked too, because a name or a file can hold text from a bank row. Error messages are never sent.

The scrubbing wraps the SDK's sender, the last step before the network, and not `beforeSend`: the SDK adds fields after `beforeSend`, and its reports of its own failures skip it. Tests start the real SDK with only the network replaced and compare the whole body, so an update that changes what's sent fails them.

Stack frames need one more check, in [stackText.ts](../../features/monitoring/stackText.ts). The SDK reads them from the stack's text, which in Node and Chrome starts with the message and is written only once. If the message was replaced since, a line of the old one could pass for a frame, so a report whose stack doesn't start with the current message is sent with no frames. A Safari stack holds no message, so its frames are sent. It can't see a message cut short exactly at the end of a line, or a replaced one when the error's name is empty, its stack has no line of code and every line of the old message looks like Safari's. Nor can it see one that was cleared or cut to its last part, when the stack's text doesn't start with a class name. No code in the app does any of these.

A failure the app handles, such as an import that breaks, is sent the same way if [errorCode.ts](../../features/monitoring/errorCode.ts) marks its code as something that broke. One the app recognizes as the owner's to put right, such as a wrong file, isn't sent. A file can still cause a report with something the app can read but not store, such as a date before there were euros. The report then says what failed, and nothing from the file. A failed database request is named from a fixed list, and nothing the database said goes with it.

A crash that shows one of the app's error pages is reported once: by the server if it happened there, and otherwise by the page, through [reportInBrowser.ts](../../features/monitoring/reportInBrowser.ts). It's reported whatever its code.

Reports are on only when `NEXT_PUBLIC_SENTRY_DSN` is set for the build. Tracing, replay, logs, breadcrumbs and the SDK's own statistics are off, and the sender drops anything that isn't an error. Source maps go to Sentry when a build has an upload token, and are deleted from what the app serves either way.

**Considered options:** a list of fields to remove was rejected, because it lets through whatever nobody thought of. Sending browser reports through the app would get past ad blockers, but adds a route that's open without a login. Failing the build when an upload fails was rejected: Sentry being down shouldn't stop a fix from shipping. The costs are reports that say what broke and where but never with which data, and a larger first load of the app.
