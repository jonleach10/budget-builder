import { FxError } from "./errors";

// Frankfurter blends many sources by default, and the product uses the ECB rate.
export const ECB_RATES_URL = "https://api.frankfurter.dev/v2/providers/ecb/rates";

/**
 * Literal loopback addresses only. A name such as localhost can be made to
 * resolve anywhere, and the URL parser already turns forms such as 127.1 into
 * 127.0.0.1.
 */
const LOOPBACK_HOSTS = new Set(["127.0.0.1", "[::1]"]);

function parsedUrl(text: string): URL | null {
  try {
    return new URL(text);
  } catch {
    return null;
  }
}

/**
 * Where rate requests go: the ECB provider, unless the server setting
 * `FX_RATES_URL` names a stand-in on this machine, as the sandbox does. Any
 * other address is refused, so a setting on hosted can't send rate requests
 * anywhere else. The error doesn't quote the setting.
 */
export function ratesServiceUrl(setting: string | undefined): string {
  if (setting === undefined || setting === "") return ECB_RATES_URL;

  const url = parsedUrl(setting);
  if (
    url === null ||
    url.protocol !== "http:" ||
    !LOOPBACK_HOSTS.has(url.hostname) ||
    url.username !== "" ||
    url.password !== "" ||
    // The request adds its own query, so the address can't carry one.
    setting.includes("?") ||
    setting.includes("#")
  ) {
    throw new FxError("refused-address");
  }
  // The parsed form, so the address checked is the address asked.
  return url.href;
}
