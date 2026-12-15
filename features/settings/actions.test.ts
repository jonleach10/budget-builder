import { revalidatePath } from "next/cache";
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as actions from "./actions";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/features/auth/requireSession", () => ({
  requireSession: vi.fn(),
  serverClient: vi.fn(),
}));
vi.mock("./categoryStore", () => ({ categoryStore: vi.fn() }));
vi.mock("./categoryChanges", () => {
  const done = vi.fn(async () => ({ ok: true }));
  return {
    addCategory: done,
    deleteCategory: done,
    moveCategory: done,
    renameCategory: done,
  };
});

beforeEach(() => {
  vi.mocked(revalidatePath).mockReset();
});

describe("category actions", () => {
  // Category names show on most screens, and the browser keeps visited screens
  // for 60 seconds, so a change refreshes every one of them.
  it.each(Object.entries(actions))("%s refreshes every screen", async (_name, action) => {
    const run = action as (...args: string[]) => Promise<unknown>;
    await run("id", "up");

    expect(vi.mocked(revalidatePath).mock.calls).toEqual([["/", "layout"]]);
  });
});
