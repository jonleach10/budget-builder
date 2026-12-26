import { expect, type APIResponse, type Page } from "./test.ts";

type OwnerApi = {
  read: <Row>(query: string) => Promise<Row[]>;
  send: (method: "PATCH" | "POST" | "DELETE", query: string, data?: unknown) => Promise<APIResponse>;
};

/**
 * The local database's API, with the owner's own session, for what no screen can
 * do yet. A backup is the one time the browser talks to it, so the session's
 * headers are taken from there.
 */
export async function ownerApi(page: Page): Promise<OwnerApi> {
  await page.goto("/settings", { waitUntil: "networkidle" });
  const asked = page.waitForRequest((request) => request.url().includes("/rest/v1/"));
  const downloaded = page.waitForEvent("download");
  await page.getByRole("button", { name: "Back Up" }).click();
  const request = await asked;
  const { apikey, authorization } = await request.allHeaders();
  await downloaded;

  const address = (query: string) => `${new URL(request.url()).origin}/rest/v1/${query}`;
  const headers = { apikey, authorization };
  return {
    read: async (query) => {
      const reply = await page.request.get(address(query), { headers });
      expect(reply.ok(), await reply.text()).toBe(true);
      return reply.json();
    },
    send: (method, query, data) => page.request.fetch(address(query), { method, headers, data }),
  };
}
