import { revalidatePath } from "next/cache";
import { expect, it, vi } from "vitest";
import { items } from "@/components/app-sidebar";
import { refreshRowScreens } from "./refreshScreens";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

/** They show no stored row. An import and Settings refresh every screen themselves. */
const NO_ROWS = ["/import", "/settings"];

it("refreshes every screen in the sidebar that shows rows, and each trip's page", () => {
  refreshRowScreens();

  const { calls } = vi.mocked(revalidatePath).mock;
  const screens = items.map(({ url }) => url).filter((url) => !NO_ROWS.includes(url));
  expect(calls.map(([path]) => path).sort()).toEqual([...screens, "/trips/[id]"].sort());
  // An address with a pattern in it needs to say that it's a page.
  expect(calls).toContainEqual(["/trips/[id]", "page"]);
});
