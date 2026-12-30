import { expect, it } from "vitest";
import { withoutTimes } from "./__fixtures__/withoutTimes";

it("takes out a report's times, whose digits can hold an amount by chance", () => {
  const body = [
    '{"event_id":"a1","sent_at":"2026-12-27T01:26:12.504Z"}',
    '{"type":"event"}',
    '{"event_id":"a1","timestamp":1798312.504,"platform":"node"}',
    '{"event_id":"a1","timestamp":1798334712.504,"platform":"node"}',
  ];

  expect(withoutTimes(body[0])).not.toContain("12.50");
  expect(withoutTimes(body[1])).toBe(body[1]);
  // Seven digits aren't a time in seconds, so it stays, and a test finds it.
  expect(withoutTimes(body[2])).toBe(body[2]);
  expect(withoutTimes(body[3])).toBe('{"event_id":"a1","timestamp":"a time","platform":"node"}');
});

it.each([
  ['{"sent_at":"12.50"}'],
  ['{"sent_at":"2026-12-27T01:26:12.504Z SAMPLE 12.50"}'],
  ['{"timestamp":"12.50"}'],
  ['{"timestamp":12.50}'],
  ['{"message":"SAMPLE REWE 12.50"}'],
])("leaves a private value where it is, in %s", (body) => {
  expect(withoutTimes(body)).toBe(body);
});
