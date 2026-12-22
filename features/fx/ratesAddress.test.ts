import { describe, expect, it } from "vitest";
import { ECB_RATES_URL, ratesServiceUrl } from "./ratesAddress";

describe("ratesServiceUrl", () => {
  it.each([
    ["no setting", undefined],
    ["an empty setting", ""],
  ])("asks the ECB provider with %s", (_label, setting) => {
    expect(ratesServiceUrl(setting)).toBe(ECB_RATES_URL);
    expect(ECB_RATES_URL).toBe(
      "https://api.frankfurter.dev/v2/providers/ecb/rates",
    );
  });

  it.each([
    "http://127.0.0.1:51234/v2/providers/ecb/rates",
    "http://127.0.0.1/rates",
    "http://[::1]:51234/v2/providers/ecb/rates",
  ])("keeps the loopback address %s", (setting) => {
    expect(ratesServiceUrl(setting)).toBe(setting);
  });

  it("asks the parsed form of a short loopback address", () => {
    expect(ratesServiceUrl("http://127.1:51234/rates")).toBe(
      "http://127.0.0.1:51234/rates",
    );
  });

  it.each([
    ["another host", "https://rates.example.com/v2/providers/ecb/rates"],
    ["the real service by setting", ECB_RATES_URL],
    ["a private network address", "http://10.0.0.5:8080/rates"],
    ["every address", "http://0.0.0.0:51234/rates"],
    ["a name, which can resolve anywhere", "http://localhost:51234/rates"],
    ["a host that starts like loopback", "http://127.0.0.1.example.com/rates"],
    ["loopback over https", "https://127.0.0.1:51234/rates"],
    ["another scheme", "file:///etc/hosts"],
    ["a login in the address", "http://user:secret@127.0.0.1:51234/rates"],
    ["a query, which the request's own would follow", "http://127.0.0.1:51234/rates?to=x"],
    ["a fragment", "http://127.0.0.1:51234/rates#x"],
    ["an IPv4-mapped address", "http://[::ffff:7f00:1]:51234/rates"],
    ["text that isn't an address", "not a url"],
    ["spaces", "   "],
  ])("refuses %s", (_label, setting) => {
    expect(() => ratesServiceUrl(setting)).toThrow(
      expect.objectContaining({ name: "FxError", reason: "refused-address" }),
    );
  });

  it("keeps the setting out of the error", () => {
    expect(() =>
      ratesServiceUrl("https://SECRET-HOST.example.com/rates"),
    ).toThrow(expect.not.objectContaining({ message: expect.stringMatching(/SECRET/) }));
  });
});
