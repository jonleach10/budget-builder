/**
 * A report without the two times the SDK writes into it, for a test that looks for a
 * private value. Their digits can hold any amount by chance: 01:26:12.504 has 12.50 in
 * it. Only a real time goes, so anything else in those fields is still found.
 */
export function withoutTimes(body: string): string {
  return body
    .replace(/"sent_at":"\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z"/g, '"sent_at":"a time"')
    .replace(/"timestamp":\d{10}(\.\d+)?(?=[,}])/g, '"timestamp":"a time"');
}
